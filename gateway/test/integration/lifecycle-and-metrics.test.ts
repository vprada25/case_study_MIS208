import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { signAccessToken } from '../../src/infrastructure/security/jwt.js';

const SECRET = 'test-secret';
const DEPRECATED_AT = Date.UTC(2027, 5, 1);
const SUNSET_AT = Date.UTC(2027, 11, 1);

describe('version lifecycle and metrics', () => {
  let upstream: FastifyInstance;
  let clock = Date.UTC(2027, 6, 1);
  let app: FastifyInstance;
  let token: string;

  beforeAll(async () => {
    upstream = Fastify();
    upstream.all('/*', async (request) => ({ url: request.url }));
    const upstreamUrl = await upstream.listen({ port: 0, host: '127.0.0.1' });
    app = buildApp({
      jwtSecret: SECRET,
      now: () => clock,
      routes: [
        { prefix: '/v1/bookings', upstreamUrl },
        { prefix: '/v2/bookings', upstreamUrl },
      ],
      lifecycles: [
        {
          prefix: '/v1/bookings',
          deprecatedAt: new Date(DEPRECATED_AT),
          sunsetAt: new Date(SUNSET_AT),
          successor: '/v2/bookings',
          documentation: 'https://hotel-booking.example/docs/migrate-to-v2',
        },
      ],
    });
    token = signAccessToken(
      { sub: 'web-app', exp: Math.floor(SUNSET_AT / 1000) + 3600 },
      SECRET,
    );
  });

  afterAll(async () => {
    await app.close();
    await upstream.close();
  });

  const get = (url: string) =>
    app.inject({
      method: 'GET',
      url,
      headers: { authorization: `Bearer ${token}` },
    });

  it('announces the deprecation of v1 while it still works', async () => {
    const response = await get('/v1/bookings/BKG-1');
    expect(response.statusCode).toBe(200);
    expect(response.headers).toMatchObject({
      deprecation: `@${DEPRECATED_AT / 1000}`,
      sunset: 'Wed, 01 Dec 2027 00:00:00 GMT',
      link:
        '</v2/bookings>; rel="successor-version", ' +
        '<https://hotel-booking.example/docs/migrate-to-v2>; rel="deprecation"',
    });
  });

  it('leaves the successor version untouched', async () => {
    const response = await get('/v2/bookings/BKG-1');
    expect(response.statusCode).toBe(200);
    expect(response.headers['deprecation']).toBeUndefined();
  });

  it('answers 410 Gone once the sunset date has passed', async () => {
    clock = SUNSET_AT;
    const response = await get('/v1/bookings/BKG-1');
    expect(response.statusCode).toBe(410);
    expect(response.json()).toMatchObject({ code: 'API_VERSION_RETIRED' });
    clock = Date.UTC(2027, 6, 1);
  });

  it('counts requests per route and status in Prometheus format', async () => {
    const metrics = await app.inject({ method: 'GET', url: '/metrics' });
    expect(metrics.headers['content-type']).toContain('text/plain');
    expect(metrics.body).toContain(
      'gateway_requests_total{route="/v1/bookings",method="GET",status="200"} 1',
    );
    expect(metrics.body).toContain(
      'gateway_requests_total{route="/v1/bookings",method="GET",status="410"} 1',
    );
    expect(metrics.body).toContain(
      'gateway_request_duration_seconds_count{route="/v2/bookings"} 1',
    );
  });
});
