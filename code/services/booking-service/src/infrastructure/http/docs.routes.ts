import { fileURLToPath } from 'node:url';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { FastifyInstance } from 'fastify';

/** The service publishes its own contract (contract first: the YAML file). */
const CONTRACT_PATH = fileURLToPath(
  new URL('../../../openapi.yaml', import.meta.url),
);

export async function registerDocsRoutes(app: FastifyInstance): Promise<void> {
  await app.register(swagger, {
    mode: 'static',
    specification: { path: CONTRACT_PATH, baseDir: '' },
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });
}
