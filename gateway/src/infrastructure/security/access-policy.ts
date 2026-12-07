import type { FastifyInstance, FastifyRequest } from 'fastify';
import { sendProblem } from '../http/problem.js';
import { verifyAccessToken } from './jwt.js';
import type { FixedWindowRateLimiter } from './rate-limiter.js';

export interface AccessPolicyOptions {
  readonly jwtSecret: string;
  readonly rateLimiter: FixedWindowRateLimiter;
  readonly now: () => number;
}

/** Operations anyone may call without a token: the availability search. */
export function isPublic(method: string, path: string): boolean {
  return method === 'GET' && path.startsWith('/v1/rooms/');
}

const pathOf = (request: FastifyRequest): string =>
  request.url.split('?')[0] ?? request.url;

declare module 'fastify' {
  interface FastifyRequest {
    /** Authenticated client (token subject); absent on public calls. */
    clientId?: string;
  }
}

/**
 * Security and protection policies of the published API (/v1): validates
 * the bearer token of protected operations and limits the requests of each
 * client (token subject, or IP address on public calls).
 */
export function registerAccessPolicy(
  app: FastifyInstance,
  options: AccessPolicyOptions,
): void {
  app.addHook('onRequest', async (request, reply) => {
    const path = pathOf(request);
    if (!path.startsWith('/v1/')) return;

    if (!isPublic(request.method, path)) {
      const header = request.headers.authorization ?? '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      const check = token
        ? verifyAccessToken(
            token,
            options.jwtSecret,
            Math.floor(options.now() / 1000),
          )
        : { valid: false as const, reason: 'missing bearer token' };
      if (!check.valid) {
        void reply.header('www-authenticate', 'Bearer');
        return sendProblem(reply, 401, 'UNAUTHENTICATED', check.reason);
      }
      request.clientId = check.claims.sub;
    }

    const clientKey = request.clientId ?? `ip:${request.ip}`;
    const decision = options.rateLimiter.consume(clientKey, options.now());
    void reply.headers({
      'ratelimit-limit': decision.limit,
      'ratelimit-remaining': decision.remaining,
      'ratelimit-reset': decision.resetSeconds,
    });
    if (!decision.allowed) {
      void reply.header('retry-after', decision.resetSeconds);
      return sendProblem(
        reply,
        429,
        'RATE_LIMIT_EXCEEDED',
        `Limit of ${decision.limit} requests per window reached`,
      );
    }
  });
}
