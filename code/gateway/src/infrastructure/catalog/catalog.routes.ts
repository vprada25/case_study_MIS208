import type { FastifyInstance } from 'fastify';
import { sendProblem } from '../http/problem.js';
import type { MonitoredService } from '../proxy/service-routes.js';

/**
 * Service catalog: the single place where consumers discover the contracts.
 * Each service publishes its own OpenAPI document at /docs/json and the
 * gateway relays it, so the catalog never goes out of date.
 */
export function registerCatalogRoutes(
  app: FastifyInstance,
  services: readonly MonitoredService[],
  timeoutMs = 2_000,
): void {
  app.get('/catalog', async () => ({
    services: services.map((service) => ({
      name: service.name,
      contract: `/catalog/${service.name}/openapi.json`,
    })),
  }));

  app.get<{ Params: { service: string } }>(
    '/catalog/:service/openapi.json',
    async (request, reply) => {
      const service = services.find((s) => s.name === request.params.service);
      if (!service) {
        return sendProblem(reply, 404, 'SERVICE_NOT_FOUND');
      }
      try {
        const response = await fetch(new URL('/docs/json', service.baseUrl), {
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) throw new Error(`status ${response.status}`);
        return reply.type('application/json').send(await response.text());
      } catch {
        return sendProblem(
          reply,
          503,
          'DEPENDENCY_UNAVAILABLE',
          `The contract of ${service.name} is not reachable`,
        );
      }
    },
  );
}
