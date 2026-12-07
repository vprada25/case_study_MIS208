import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { CORRELATION_HEADER } from '../observability/correlation-id.js';
import { sendProblem } from '../http/problem.js';
import type { ServiceRoute } from './service-routes.js';

export interface ProxyOptions {
  readonly routes: readonly ServiceRoute[];
  /** Maximum wait for the upstream service. */
  readonly upstreamTimeoutMs: number;
}

/** Headers that belong to one connection and are never forwarded. */
const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
]);

/** The token ends at the gateway; services receive the client id instead. */
const NOT_FORWARDED = new Set([...HOP_BY_HOP, 'authorization']);

/** fetch already decoded the body, so its encoding headers no longer apply. */
const NOT_RETURNED = new Set([...HOP_BY_HOP, 'content-encoding']);

function forwardedHeaders(request: FastifyRequest): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (value === undefined || NOT_FORWARDED.has(name)) continue;
    headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  headers.set(CORRELATION_HEADER, request.id);
  headers.set('x-forwarded-for', request.ip);
  if (request.clientId) headers.set('x-client-id', request.clientId);
  return headers;
}

async function forward(
  route: ServiceRoute,
  request: FastifyRequest,
  reply: FastifyReply,
  timeoutMs: number,
): Promise<FastifyReply> {
  const body = request.body instanceof Buffer ? request.body : undefined;
  let upstream: Response;
  try {
    upstream = await fetch(new URL(request.url, route.upstreamUrl), {
      method: request.method,
      headers: forwardedHeaders(request),
      ...(body && body.length > 0 ? { body } : {}),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    request.log.warn(
      { upstream: route.upstreamUrl, error: (error as Error).message },
      'upstream call failed',
    );
    return timedOut
      ? sendProblem(reply, 504, 'UPSTREAM_TIMEOUT', `${route.prefix} timed out`)
      : sendProblem(
          reply,
          503,
          'DEPENDENCY_UNAVAILABLE',
          `${route.prefix} is unavailable`,
        );
  }
  upstream.headers.forEach((value, name) => {
    if (!NOT_RETURNED.has(name)) void reply.header(name, value);
  });
  const payload = Buffer.from(await upstream.arrayBuffer());
  return reply.status(upstream.status).send(payload);
}

/**
 * Reverse proxy of the published API. Every prefix of the route table is
 * sent, path and query unchanged, to the service that owns it. Bodies are
 * forwarded as raw bytes: the gateway neither parses nor transforms them.
 */
export async function registerProxyRoutes(
  app: FastifyInstance,
  options: ProxyOptions,
): Promise<void> {
  app.removeAllContentTypeParsers();
  app.addContentTypeParser(
    '*',
    { parseAs: 'buffer', bodyLimit: 1_048_576 },
    (_request, body, done) => done(null, body),
  );
  for (const route of options.routes) {
    const handler = (request: FastifyRequest, reply: FastifyReply) =>
      forward(route, request, reply, options.upstreamTimeoutMs);
    app.all(route.prefix, handler);
    app.all(`${route.prefix}/*`, handler);
  }
}
