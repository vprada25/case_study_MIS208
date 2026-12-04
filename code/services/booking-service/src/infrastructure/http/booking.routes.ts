import type { IdempotentExecutor } from '@hotel-booking/shared-kernel';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { CancelBookingUseCase } from '../../application/cancel-booking.use-case.js';
import type { CreateBookingUseCase } from '../../application/create-booking.use-case.js';
import type { GetBookingUseCase } from '../../application/get-booking.use-case.js';
import type { BookingError } from '../../domain/booking-errors.js';
import { parseDate, toBookingResponse } from './presenters.js';
import { toProblem } from './problem.js';
import {
  bookingIdParamsSchema,
  cancelBookingBodySchema,
  createBookingBodySchema,
  idempotencyHeadersSchema,
  type BookingIdParams,
  type CancelBookingBody,
  type CreateBookingBody,
  type IdempotencyHeaders,
} from './schemas.js';

/** What a retry with the same Idempotency-Key receives again. */
export interface StoredResponse {
  readonly statusCode: number;
  readonly body: unknown;
  readonly location?: string;
}

export interface BookingRouteDependencies {
  readonly createBooking: CreateBookingUseCase;
  readonly cancelBooking: CancelBookingUseCase;
  readonly getBooking: GetBookingUseCase;
  readonly idempotency: IdempotentExecutor<StoredResponse>;
}

const problemResponse = (error: BookingError): StoredResponse => {
  const problem = toProblem(error);
  return { statusCode: problem.status, body: problem };
};

function send(reply: FastifyReply, response: StoredResponse): FastifyReply {
  if (response.statusCode >= 400) reply.type('application/problem+json');
  if (response.location) reply.header('location', response.location);
  return reply.status(response.statusCode).send(response.body);
}

/** Public operations of the booking task service (routed by the gateway). */
export function registerBookingRoutes(
  app: FastifyInstance,
  deps: BookingRouteDependencies,
): void {
  app.post<{ Body: CreateBookingBody; Headers: IdempotencyHeaders }>(
    '/v1/bookings',
    {
      schema: {
        body: createBookingBodySchema,
        headers: idempotencyHeadersSchema,
      },
    },
    async (request, reply) => {
      const { checkIn, checkOut, ...rest } = request.body;
      const key = request.headers['idempotency-key'];
      const response = await deps.idempotency.execute(key, async () => {
        const result = await deps.createBooking.execute({
          ...rest,
          checkIn: parseDate(checkIn),
          checkOut: parseDate(checkOut),
        });
        if (!result.ok) return problemResponse(result.error);
        return {
          statusCode: 201,
          body: toBookingResponse(result.value),
          location: `/v1/bookings/${result.value.id}`,
        };
      });
      return send(reply, response);
    },
  );

  app.get<{ Params: BookingIdParams }>(
    '/v1/bookings/:bookingId',
    { schema: { params: bookingIdParamsSchema } },
    async (request, reply) => {
      const result = await deps.getBooking.execute(request.params.bookingId);
      return send(
        reply,
        result.ok
          ? { statusCode: 200, body: toBookingResponse(result.value) }
          : problemResponse(result.error),
      );
    },
  );

  app.post<{ Params: BookingIdParams; Body: CancelBookingBody | null }>(
    '/v1/bookings/:bookingId/cancel',
    {
      schema: {
        params: bookingIdParamsSchema,
        body: cancelBookingBodySchema,
      },
    },
    async (request, reply) => {
      const reason = request.body?.reason;
      const result = await deps.cancelBooking.execute({
        bookingId: request.params.bookingId,
        ...(reason ? { reason } : {}),
      });
      return send(
        reply,
        result.ok
          ? { statusCode: 200, body: toBookingResponse(result.value) }
          : problemResponse(result.error),
      );
    },
  );
}
