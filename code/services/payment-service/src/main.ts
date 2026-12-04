import { buildApp } from './app.js';

const port = Number(process.env['PAYMENT_SERVICE_PORT'] ?? 3003);
const app = buildApp({ logger: true, docs: true });

try {
  await app.listen({ port, host: '0.0.0.0' });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
