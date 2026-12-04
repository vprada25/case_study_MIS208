import type { FastifyInstance } from 'fastify';

export const SERVICE_NAME = 'api-gateway';

export function registerHealthRoutes(app: FastifyInstance): void {
  app.get('/health', async () => ({ status: 'UP', service: SERVICE_NAME }));
}
