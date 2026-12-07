import { RabbitMqEventBus } from '@hotel-booking/rabbitmq-event-bus';
import { buildApp } from './app.js';

const env = process.env;
const port = Number(env['NOTIFICATION_SERVICE_PORT'] ?? 3004);

// Its own durable queue: events wait there while the service is down.
const eventBus = await RabbitMqEventBus.connect({
  url: env['RABBITMQ_URL'] ?? 'amqp://localhost:5672',
  appId: 'notification-service',
  queue: 'notification-service.booking-events',
});
const app = buildApp({ logger: true, docs: true, eventBus });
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
