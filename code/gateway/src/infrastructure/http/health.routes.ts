import type { FastifyInstance } from 'fastify';
import type { MonitoredService } from '../proxy/service-routes.js';

export const SERVICE_NAME = 'api-gateway';

type ServiceStatus = 'UP' | 'DOWN';

async function probe(
  service: MonitoredService,
  timeoutMs: number,
): Promise<ServiceStatus> {
  try {
    const response = await fetch(new URL('/health', service.baseUrl), {
      signal: AbortSignal.timeout(timeoutMs),
    });
    return response.ok ? 'UP' : 'DOWN';
  } catch {
    return 'DOWN';
  }
}

/**
 * /health reports the gateway itself; /health/services asks every service
 * for its own /health and answers 503 when any of them is down.
 */
export function registerHealthRoutes(
  app: FastifyInstance,
  services: readonly MonitoredService[] = [],
  timeoutMs = 1_000,
): void {
  app.get('/health', async () => ({ status: 'UP', service: SERVICE_NAME }));

  app.get('/health/services', async (_request, reply) => {
    const statuses = await Promise.all(
      services.map(async (service) => ({
        service: service.name,
        status: await probe(service, timeoutMs),
      })),
    );
    const allUp = statuses.every((entry) => entry.status === 'UP');
    return reply
      .status(allUp ? 200 : 503)
      .send({ status: allUp ? 'UP' : 'DEGRADED', services: statuses });
  });
}
