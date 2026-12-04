import { buildApp } from './app.js';

const port = Number(process.env['ROOM_INVENTORY_SERVICE_PORT'] ?? 3001);
const app = buildApp({
  logger: true,
  docs: true,
  holdExpiryIntervalMs: 60_000,
});

try {
  await app.listen({ port, host: '0.0.0.0' });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
