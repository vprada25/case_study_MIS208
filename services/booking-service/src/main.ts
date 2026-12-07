import { RabbitMqEventBus } from '@hotel-booking/rabbitmq-event-bus';
import { buildApp } from './app.js';

const env = process.env;
const port = Number(env['BOOKING_SERVICE_PORT'] ?? 3002);

// Publishes BookingConfirmed, BookingCancelled and BookingFailed.
const eventBus = await RabbitMqEventBus.connect({
  url: env['RABBITMQ_URL'] ?? 'amqp://localhost:5672',
  appId: 'booking-service',
});
const app = buildApp({
  logger: true,
  docs: true,
  eventBus,
  roomInventoryUrl:
    env['ROOM_INVENTORY_SERVICE_URL'] ?? 'http://localhost:3001',
  paymentUrl: env['PAYMENT_SERVICE_URL'] ?? 'http://localhost:3003',
  recoveryIntervalMs: 60_000,
});
app.addHook('onClose', () => eventBus.close());

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close());
}

try {
  await app.listen({ port, host: '0.0.0.0' });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
