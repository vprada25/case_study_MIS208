import {
  IdempotentExecutor,
  InMemoryEventBus,
  InMemoryIdempotencyStore,
  type EventBus,
} from '@hotel-booking/shared-kernel';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  CreatePaymentUseCase,
  GetPaymentUseCase,
  RefundPaymentUseCase,
} from './application/payment.use-cases.js';
import type {
  Clock,
  IdGenerator,
  PaymentProvider,
} from './application/ports.js';
import { registerDocsRoutes } from './infrastructure/http/docs.routes.js';
import { registerHealthRoutes } from './infrastructure/http/health.routes.js';
import {
  registerPaymentRoutes,
  type StoredResponse,
} from './infrastructure/http/payment.routes.js';
import { registerProblemHandler } from './infrastructure/http/problem.js';
import { SimulatedPaymentProvider } from './infrastructure/payment-provider/simulated-payment-provider.js';
import { InMemoryPaymentRepository } from './infrastructure/persistence/in-memory-payment-repository.js';
import {
  RandomIdGenerator,
  SystemClock,
} from './infrastructure/system/system-adapters.js';

export interface AppOptions {
  readonly logger?: boolean;
  readonly clock?: Clock;
  readonly ids?: IdGenerator;
  readonly provider?: PaymentProvider;
  readonly eventBus?: EventBus;
  /** Publishes Swagger UI at /docs. */
  readonly docs?: boolean;
}

/** Composition root: wires adapters, use cases and routes. */
export function buildApp(options: AppOptions = {}): FastifyInstance {
  const clock = options.clock ?? new SystemClock();
  const ids = options.ids ?? new RandomIdGenerator();
  const provider = options.provider ?? new SimulatedPaymentProvider();
  const payments = new InMemoryPaymentRepository();

  const app = Fastify({
    logger: options.logger ?? false,
    // Log lines carry the correlation id assigned by the API Gateway.
    requestIdHeader: 'x-correlation-id',
  });
  const eventBus =
    options.eventBus ??
    new InMemoryEventBus((error) => app.log.error(error, 'event handler'));

  registerProblemHandler(app);
  if (options.docs) {
    void app.register(registerDocsRoutes);
  }
  registerHealthRoutes(app);
  registerPaymentRoutes(app, {
    createPayment: new CreatePaymentUseCase(
      payments,
      provider,
      eventBus,
      clock,
      ids,
    ),
    refundPayment: new RefundPaymentUseCase(
      payments,
      provider,
      eventBus,
      clock,
      ids,
    ),
    getPayment: new GetPaymentUseCase(payments),
    // Server errors are not stored: the client may retry them.
    idempotency: new IdempotentExecutor<StoredResponse>(
      new InMemoryIdempotencyStore(),
      (response) => response.statusCode < 500,
    ),
  });
  return app;
}
