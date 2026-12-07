import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { signAccessToken } from '../../src/infrastructure/security/jwt.js';

const SECRET = 'test-secret';
const NOW = 1_800_000_000_000;

interface Received {
  readonly method: string;
  readonly url: string;
  readonly headers: Record<string, unknown>;
  readonly body: unknown;
}

/** Upstream service that echoes what it receives. */
async function startUpstream(): Promise<{
  server: FastifyInstance;
  url: string;
  received: Received[];
}> {
  const received: Received[] = [];
  const server = Fastify();
  server.all('/*', async (request, reply) => {
    received.push({
      method: request.method,
      url: request.url,
      headers: request.headers,
      body: request.body,
    });
    if (request.url === '/health') return { status: 'UP' };
    if (request.url === '/docs/json') return { openapi: '3.1.0' };
    return reply
      .status(request.method === 'POST' ? 201 : 200)
      .header('x-upstream', 'yes')
      .send({ ok: true, url: request.url });
  });
  const url = await server.listen({ port: 0, host: '127.0.0.1' });
  return { server, url, received };
}

const tokenFor = (sub: string, expMs = NOW + 60_000): string =>
  signAccessToken({ sub, exp: Math.floor(expMs / 1000) }, SECRET);

describe('API Gateway', () => {
  let upstream: Awaited<ReturnType<typeof startUpstream>>;
  let app: FastifyInstance;
  const deadUrl = 'http://127.0.0.1:9';

  beforeAll(async () => {
    upstream = await startUpstream();
    app = buildApp({
      jwtSecret: SECRET,
      now: () => NOW,
      rateLimit: { limit: 3, windowMs: 60_000 },
      upstreamTimeoutMs: 500,
      routes: [
        { prefix: '/v1/rooms', upstreamUrl: upstream.url },
        { prefix: '/v1/bookings', upstreamUrl: upstream.url },
        { prefix: '/v1/payments', upstreamUrl: deadUrl },
      ],
      services: [
        { name: 'room-inventory-service', baseUrl: upstream.url },
        { name: 'payment-service', baseUrl: deadUrl },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
    await upstream.server.close();
  });

  it('routes the public availability search without a token', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/v1/rooms/availability?hotelId=HTL-BOG-01',
      remoteAddress: '10.0.0.1',
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ok: true,
      url: '/v1/rooms/availability?hotelId=HTL-BOG-01',
    });
    expect(response.headers['x-upstream']).toBe('yes');
    expect(response.headers['ratelimit-remaining']).toBe('2');
  });

  it('forwards the body, the correlation id and the client id', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/v1/bookings',
      headers: {
        authorization: `Bearer ${tokenFor('web-app')}`,
        'idempotency-key': '4f1c2b8e-0000-4000-8000-000000000001',
        'x-correlation-id': 'trace-12345678',
      },
      payload: { hotelId: 'HTL-BOG-01' },
    });
    expect(response.statusCode).toBe(201);
    expect(response.headers['x-correlation-id']).toBe('trace-12345678');
    const last = upstream.received.at(-1);
    expect(last?.body).toEqual({ hotelId: 'HTL-BOG-01' });
    expect(last?.headers).toMatchObject({
      'x-correlation-id': 'trace-12345678',
      'x-client-id': 'web-app',
      'idempotency-key': '4f1c2b8e-0000-4000-8000-000000000001',
    });
    expect(last?.headers['authorization']).toBeUndefined();
  });

  it('creates a correlation id when the caller sends none', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/health',
    });
    expect(response.headers['x-correlation-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('rejects protected operations without a valid token', async () => {
    const missing = await app.inject({ method: 'GET', url: '/v1/bookings/1' });
    expect(missing.statusCode).toBe(401);
    expect(missing.headers['www-authenticate']).toBe('Bearer');
    expect(missing.json()).toMatchObject({ code: 'UNAUTHENTICATED' });

    const expired = await app.inject({
      method: 'GET',
      url: '/v1/bookings/1',
      headers: { authorization: `Bearer ${tokenFor('web-app', NOW)}` },
    });
    expect(expired.json()).toMatchObject({ detail: 'token expired' });
  });

  it('limits the requests of each client', async () => {
    const call = () =>
      app.inject({
        method: 'GET',
        url: '/v1/bookings/1',
        headers: { authorization: `Bearer ${tokenFor('busy-agency')}` },
      });
    const statuses = [];
    for (let i = 0; i < 4; i += 1) statuses.push((await call()).statusCode);
    expect(statuses).toEqual([200, 200, 200, 429]);
    const rejected = await call();
    expect(rejected.headers['retry-after']).toBe('60');
    expect(rejected.json()).toMatchObject({ code: 'RATE_LIMIT_EXCEEDED' });
  });

  it('does not publish internal operations such as room holds', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/v1/room-holds',
      headers: { authorization: `Bearer ${tokenFor('web-app')}` },
      payload: {},
    });
    expect(response.statusCode).toBe(404);
    expect(response.headers['content-type']).toContain(
      'application/problem+json',
    );
  });

  it('answers 503 when the upstream service is down', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/v1/payments/PAY-1',
      headers: { authorization: `Bearer ${tokenFor('reception')}` },
    });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ code: 'DEPENDENCY_UNAVAILABLE' });
  });

  it('reports the health of every service', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/health/services',
    });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      status: 'DEGRADED',
      services: [
        { service: 'room-inventory-service', status: 'UP' },
        { service: 'payment-service', status: 'DOWN' },
      ],
    });
  });

  it('publishes the contract catalog', async () => {
    const catalog = await app.inject({ method: 'GET', url: '/catalog' });
    expect(catalog.json()).toEqual({
      services: [
        {
          name: 'room-inventory-service',
          contract: '/catalog/room-inventory-service/openapi.json',
        },
        {
          name: 'payment-service',
          contract: '/catalog/payment-service/openapi.json',
        },
      ],
    });
    const contract = await app.inject({
      method: 'GET',
      url: '/catalog/room-inventory-service/openapi.json',
    });
    expect(contract.json()).toEqual({ openapi: '3.1.0' });
  });
});
