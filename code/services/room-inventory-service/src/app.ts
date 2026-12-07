import { KeyedLock } from '@hotel-booking/shared-kernel';
import Fastify, { type FastifyInstance } from 'fastify';
import { CheckAvailabilityUseCase } from './application/check-availability.use-case.js';
import { CreateRoomHoldUseCase } from './application/create-room-hold.use-case.js';
import type { Clock, IdGenerator } from './application/ports.js';
import {
  ConfirmRoomHoldUseCase,
  ExpireRoomHoldsUseCase,
  ReleaseRoomHoldUseCase,
} from './application/room-hold-lifecycle.use-cases.js';
import { registerAvailabilityRoutes } from './infrastructure/http/availability.routes.js';
import { registerDocsRoutes } from './infrastructure/http/docs.routes.js';
import { registerHealthRoutes } from './infrastructure/http/health.routes.js';
import { registerProblemHandler } from './infrastructure/http/problem.js';
import { registerRoomHoldRoutes } from './infrastructure/http/room-hold.routes.js';
import { InMemoryInventoryCatalog } from './infrastructure/persistence/in-memory-inventory-catalog.js';
import { InMemoryRoomHoldRepository } from './infrastructure/persistence/in-memory-room-hold-repository.js';
import {
  createDefaultSeed,
  type InventorySeed,
} from './infrastructure/persistence/inventory-seed.js';
import {
  RandomIdGenerator,
  SystemClock,
} from './infrastructure/system/system-adapters.js';

export interface AppOptions {
  readonly logger?: boolean;
  readonly clock?: Clock;
  readonly ids?: IdGenerator;
  readonly seed?: InventorySeed;
  /** Publishes Swagger UI at /docs. */
  readonly docs?: boolean;
  /** Runs the hold expiry job with this period; disabled when omitted. */
  readonly holdExpiryIntervalMs?: number;
}

/** Composition root: wires adapters, use cases and routes. */
export function buildApp(options: AppOptions = {}): FastifyInstance {
  const clock = options.clock ?? new SystemClock();
  const ids = options.ids ?? new RandomIdGenerator();
  const catalog = new InMemoryInventoryCatalog(
    options.seed ?? createDefaultSeed(),
  );
  const holds = new InMemoryRoomHoldRepository();

  const app = Fastify({
    logger: options.logger ?? false,
    // Log lines carry the correlation id assigned by the API Gateway.
    requestIdHeader: 'x-correlation-id',
  });
  registerProblemHandler(app);
  if (options.docs) {
    void app.register(registerDocsRoutes);
  }
  registerHealthRoutes(app);
  registerAvailabilityRoutes(
    app,
    new CheckAvailabilityUseCase(catalog, holds, clock),
  );
  registerRoomHoldRoutes(app, {
    createRoomHold: new CreateRoomHoldUseCase(
      catalog,
      holds,
      new KeyedLock(),
      clock,
      ids,
    ),
    confirmRoomHold: new ConfirmRoomHoldUseCase(holds, clock),
    releaseRoomHold: new ReleaseRoomHoldUseCase(holds),
    clock,
  });

  if (options.holdExpiryIntervalMs !== undefined) {
    scheduleHoldExpiry(
      app,
      new ExpireRoomHoldsUseCase(holds, clock),
      options.holdExpiryIntervalMs,
    );
  }
  return app;
}

function scheduleHoldExpiry(
  app: FastifyInstance,
  expireRoomHolds: ExpireRoomHoldsUseCase,
  intervalMs: number,
): void {
  let timer: NodeJS.Timeout | undefined;
  app.addHook('onReady', async () => {
    timer = setInterval(() => {
      expireRoomHolds
        .execute()
        .then((expired) => {
          if (expired > 0) app.log.info({ expired }, 'room holds expired');
        })
        .catch((error: unknown) => app.log.error(error));
    }, intervalMs);
    timer.unref();
  });
  app.addHook('onClose', async () => clearInterval(timer));
}
