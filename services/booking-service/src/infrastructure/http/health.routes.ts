import type { FastifyInstance } from 'fastify';

export const SERVICE_NAME = 'booking-service';

export function registerHealthRoutes(app: FastifyInstance): void {
  app.get('/health', async () => ({ status: 'UP', service: SERVICE_NAME }));
}
