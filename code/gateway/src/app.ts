import Fastify, { type FastifyInstance } from 'fastify';
import { registerCatalogRoutes } from './infrastructure/catalog/catalog.routes.js';
import { registerHealthRoutes } from './infrastructure/http/health.routes.js';
import { registerProblemHandler } from './infrastructure/http/problem.js';
import {
  CORRELATION_HEADER,
  correlationIdOf,
} from './infrastructure/observability/correlation-id.js';
import { registerProxyRoutes } from './infrastructure/proxy/proxy.routes.js';
import {
  MONITORED_SERVICES,
  SERVICE_ROUTES,
  type MonitoredService,
  type ServiceRoute,
} from './infrastructure/proxy/service-routes.js';
import { registerAccessPolicy } from './infrastructure/security/access-policy.js';
import {
  FixedWindowRateLimiter,
  type RateLimitPolicy,
} from './infrastructure/security/rate-limiter.js';

export const DEFAULT_RATE_LIMIT: RateLimitPolicy = {
  limit: 100,
  windowMs: 60_000,
};

export interface AppOptions {
  readonly logger?: boolean;
  /** Secret of the HS256 access tokens. */
  readonly jwtSecret?: string;
  readonly rateLimit?: RateLimitPolicy;
  readonly routes?: readonly ServiceRoute[];
  readonly services?: readonly MonitoredService[];
  readonly upstreamTimeoutMs?: number;
  readonly now?: () => number;
}

/** Composition root: wires adapters, use cases and routes. */
export function buildApp(options: AppOptions = {}): FastifyInstance {
  const app = Fastify({
    logger: options.logger ?? false,
    genReqId: correlationIdOf,
  });
  const services = options.services ?? MONITORED_SERVICES;

  app.addHook('onRequest', async (request, reply) => {
    void reply.header(CORRELATION_HEADER, request.id);
  });
  registerProblemHandler(app);
  registerHealthRoutes(app, services);
  registerCatalogRoutes(app, services);
  registerAccessPolicy(app, {
    jwtSecret: options.jwtSecret ?? 'dev-only-secret-change-me',
    rateLimiter: new FixedWindowRateLimiter(
      options.rateLimit ?? DEFAULT_RATE_LIMIT,
    ),
    now: options.now ?? Date.now,
  });
  void app.register(registerProxyRoutes, {
    routes: options.routes ?? SERVICE_ROUTES,
    upstreamTimeoutMs: options.upstreamTimeoutMs ?? 5_000,
  });
  return app;
}
