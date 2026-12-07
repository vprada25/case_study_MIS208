import {
  IdempotentExecutor,
  InMemoryEventBus,
  InMemoryIdempotencyStore,
  type EventBus,
} from '@hotel-booking/shared-kernel';
import Fastify, { type FastifyInstance } from 'fastify';
import { CancelBookingUseCase } from './application/cancel-booking.use-case.js';
import { CreateBookingUseCase } from './application/create-booking.use-case.js';
import { GetBookingUseCase } from './application/get-booking.use-case.js';
import type {
  Clock,
  IdGenerator,
  PaymentGateway,
  RoomInventoryGateway,
} from './application/ports.js';
import { RecoverPendingBookingsUseCase } from './application/recover-pending-bookings.use-case.js';
import { HttpPaymentGateway } from './infrastructure/gateways/http-payment-gateway.js';
import { HttpRoomInventoryGateway } from './infrastructure/gateways/http-room-inventory-gateway.js';
import {
  DEFAULT_HTTP_OPTIONS,
  JsonHttpClient,
  type JsonHttpClientOptions,
} from './infrastructure/gateways/json-http-client.js';
import {
  registerBookingRoutes,
  type StoredResponse,
} from './infrastructure/http/booking.routes.js';
import { registerDocsRoutes } from './infrastructure/http/docs.routes.js';
import { registerHealthRoutes } from './infrastructure/http/health.routes.js';
import { registerProblemHandler } from './infrastructure/http/problem.js';
import { InMemoryBookingRepository } from './infrastructure/persistence/in-memory-booking-repository.js';
import {
  RandomIdGenerator,
  SystemClock,
} from './infrastructure/system/system-adapters.js';

export interface AppOptions {
  readonly logger?: boolean;
  readonly clock?: Clock;
  readonly ids?: IdGenerator;
  readonly eventBus?: EventBus;
  /** Base URLs of the saga participants (used when no gateway is given). */
  readonly roomInventoryUrl?: string;
  readonly paymentUrl?: string;
  readonly http?: JsonHttpClientOptions;
  readonly inventory?: RoomInventoryGateway;
  readonly payments?: PaymentGateway;
  /** Publishes Swagger UI at /docs. */
  readonly docs?: boolean;
  /** Runs the recovery of stuck sagas with this period; off when omitted. */
  readonly recoveryIntervalMs?: number;
}

/** Composition root: wires adapters, use cases and routes. */
export function buildApp(options: AppOptions = {}): FastifyInstance {
  const clock = options.clock ?? new SystemClock();
  const ids = options.ids ?? new RandomIdGenerator();
  const http = options.http ?? DEFAULT_HTTP_OPTIONS;
  const inventory =
    options.inventory ??
    new HttpRoomInventoryGateway(
      new JsonHttpClient(
        options.roomInventoryUrl ?? 'http://localhost:3001',
        http,
      ),
    );
  const payments =
    options.payments ??
    new HttpPaymentGateway(
      new JsonHttpClient(options.paymentUrl ?? 'http://localhost:3003', http),
    );
  const bookings = new InMemoryBookingRepository();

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
  registerBookingRoutes(app, {
    createBooking: new CreateBookingUseCase(
      bookings,
      inventory,
      payments,
      eventBus,
      clock,
      ids,
    ),
    cancelBooking: new CancelBookingUseCase(
      bookings,
      inventory,
      payments,
      eventBus,
      clock,
      ids,
    ),
    getBooking: new GetBookingUseCase(bookings),
    // A 503 is not stored: the client may retry it with the same key.
    idempotency: new IdempotentExecutor<StoredResponse>(
      new InMemoryIdempotencyStore(),
      (response) => response.statusCode < 500,
    ),
  });

  if (options.recoveryIntervalMs !== undefined) {
    scheduleRecovery(
      app,
      new RecoverPendingBookingsUseCase(
        bookings,
        inventory,
        payments,
        eventBus,
        clock,
        ids,
      ),
      options.recoveryIntervalMs,
    );
  }
  return app;
}

function scheduleRecovery(
  app: FastifyInstance,
  recoverPendingBookings: RecoverPendingBookingsUseCase,
  intervalMs: number,
): void {
  let timer: NodeJS.Timeout | undefined;
  app.addHook('onReady', async () => {
    timer = setInterval(() => {
      recoverPendingBookings
        .execute()
        .then((recovered) => {
          if (recovered > 0) app.log.info({ recovered }, 'bookings recovered');
        })
        .catch((error: unknown) => app.log.error(error));
    }, intervalMs);
    timer.unref();
  });
  app.addHook('onClose', async () => clearInterval(timer));
}
