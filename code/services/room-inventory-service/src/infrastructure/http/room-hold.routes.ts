import type { FastifyInstance } from 'fastify';
import type { Clock } from '../../application/ports.js';
import type { CreateRoomHoldUseCase } from '../../application/create-room-hold.use-case.js';
import type {
  ConfirmRoomHoldUseCase,
  ReleaseRoomHoldUseCase,
} from '../../application/room-hold-lifecycle.use-cases.js';
import { parseDate, toRoomHoldResponse } from './presenters.js';
import { sendDomainError } from './problem.js';
import {
  createRoomHoldBodySchema,
  holdIdParamsSchema,
  type CreateRoomHoldBody,
  type HoldIdParams,
} from './schemas.js';

export interface RoomHoldRouteDependencies {
  readonly createRoomHold: CreateRoomHoldUseCase;
  readonly confirmRoomHold: ConfirmRoomHoldUseCase;
  readonly releaseRoomHold: ReleaseRoomHoldUseCase;
  readonly clock: Clock;
}

/** Internal operations used by booking-service (not routed by the gateway). */
export function registerRoomHoldRoutes(
  app: FastifyInstance,
  deps: RoomHoldRouteDependencies,
): void {
  app.post<{ Body: CreateRoomHoldBody }>(
    '/v1/room-holds',
    { schema: { body: createRoomHoldBodySchema } },
    async (request, reply) => {
      const { checkIn, checkOut, ...rest } = request.body;
      const result = await deps.createRoomHold.execute({
        ...rest,
        checkIn: parseDate(checkIn),
        checkOut: parseDate(checkOut),
      });
      if (!result.ok) return sendDomainError(reply, result.error);

      return reply
        .status(201)
        .send(toRoomHoldResponse(result.value, deps.clock.now()));
    },
  );

  app.post<{ Params: HoldIdParams }>(
    '/v1/room-holds/:holdId/confirm',
    { schema: { params: holdIdParamsSchema } },
    async (request, reply) => {
      const result = await deps.confirmRoomHold.execute(request.params.holdId);
      if (!result.ok) return sendDomainError(reply, result.error);

      return reply.send(toRoomHoldResponse(result.value, deps.clock.now()));
    },
  );

  app.delete<{ Params: HoldIdParams }>(
    '/v1/room-holds/:holdId',
    { schema: { params: holdIdParamsSchema } },
    async (request, reply) => {
      const result = await deps.releaseRoomHold.execute(request.params.holdId);
      if (!result.ok) return sendDomainError(reply, result.error);

      return reply.status(204).send();
    },
  );
}
