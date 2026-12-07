import { InMemoryEventBus, type EventBus } from '@hotel-booking/shared-kernel';
import Fastify, { type FastifyInstance } from 'fastify';
import { ListNotificationsUseCase } from './application/list-notifications.use-case.js';
import { NotifyCustomerUseCase } from './application/notify-customer.use-case.js';
import type { Clock, EmailSender, IdGenerator } from './application/ports.js';
import { LogEmailSender } from './infrastructure/email/log-email-sender.js';
import { registerDocsRoutes } from './infrastructure/http/docs.routes.js';
import { registerHealthRoutes } from './infrastructure/http/health.routes.js';
import { registerNotificationRoutes } from './infrastructure/http/notification.routes.js';
import { subscribeToBookingEvents } from './infrastructure/messaging/booking-event-subscriptions.js';
import { InMemoryNotificationLog } from './infrastructure/persistence/in-memory-notification-log.js';
import {
  RandomIdGenerator,
  SystemClock,
} from './infrastructure/system/system-adapters.js';

export interface AppOptions {
  readonly logger?: boolean;
  readonly clock?: Clock;
  readonly ids?: IdGenerator;
  /** Where the booking events come from (RabbitMQ in main.ts). */
  readonly eventBus?: EventBus;
  readonly emailSender?: EmailSender;
  /** Publishes Swagger UI at /docs. */
  readonly docs?: boolean;
}

/** Composition root: wires adapters, use cases, subscriptions and routes. */
export function buildApp(options: AppOptions = {}): FastifyInstance {
  const app = Fastify({
    logger: options.logger ?? false,
    // Log lines carry the correlation id assigned by the API Gateway.
    requestIdHeader: 'x-correlation-id',
  });
  const log = new InMemoryNotificationLog();
  const notifyCustomer = new NotifyCustomerUseCase(
    log,
    options.emailSender ?? new LogEmailSender(app.log),
    options.clock ?? new SystemClock(),
    options.ids ?? new RandomIdGenerator(),
  );
  subscribeToBookingEvents(
    options.eventBus ?? new InMemoryEventBus(),
    notifyCustomer,
  );

  if (options.docs) {
    void app.register(registerDocsRoutes);
  }
  registerHealthRoutes(app);
  registerNotificationRoutes(app, new ListNotificationsUseCase(log));
  return app;
}
