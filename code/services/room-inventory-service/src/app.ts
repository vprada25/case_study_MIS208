import Fastify, { type FastifyInstance } from 'fastify';
import { registerHealthRoutes } from './infrastructure/http/health.routes.js';

export interface AppOptions {
  readonly logger?: boolean;
}

/** Composition root: wires adapters, use cases and routes. */
export function buildApp(options: AppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });
  registerHealthRoutes(app);
  return app;
}
