import { RabbitMqEventBus } from '@hotel-booking/rabbitmq-event-bus';
import { buildApp } from './app.js';

const env = process.env;
const port = Number(env['PAYMENT_SERVICE_PORT'] ?? 3003);

// Publishes PaymentCompleted and PaymentRefunded.
const eventBus = await RabbitMqEventBus.connect({
  url: env['RABBITMQ_URL'] ?? 'amqp://localhost:5672',
  appId: 'payment-service',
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
