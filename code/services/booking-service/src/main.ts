import { buildApp } from './app.js';

const env = process.env;
const port = Number(env['BOOKING_SERVICE_PORT'] ?? 3002);
const app = buildApp({
  logger: true,
  docs: true,
  roomInventoryUrl:
    env['ROOM_INVENTORY_SERVICE_URL'] ?? 'http://localhost:3001',
  paymentUrl: env['PAYMENT_SERVICE_URL'] ?? 'http://localhost:3003',
  recoveryIntervalMs: 60_000,
});

try {
  await app.listen({ port, host: '0.0.0.0' });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
