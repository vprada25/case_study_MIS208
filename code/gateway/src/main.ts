import { buildApp } from './app.js';

const port = Number(process.env['GATEWAY_PORT'] ?? 3000);
const app = buildApp({ logger: true });

try {
  await app.listen({ port, host: '0.0.0.0' });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
