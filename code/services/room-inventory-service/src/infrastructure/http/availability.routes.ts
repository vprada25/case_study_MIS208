import type { FastifyInstance } from 'fastify';
import type { CheckAvailabilityUseCase } from '../../application/check-availability.use-case.js';
import { parseDate, toAvailabilityResponse } from './presenters.js';
import { sendDomainError } from './problem.js';
import { availabilityQuerySchema, type AvailabilityQuery } from './schemas.js';

/** Availability changes in real time: cache only for a few seconds. */
const CACHE_CONTROL = 'public, max-age=5';

export function registerAvailabilityRoutes(
  app: FastifyInstance,
  checkAvailability: CheckAvailabilityUseCase,
): void {
  app.get<{ Querystring: AvailabilityQuery }>(
    '/v1/rooms/availability',
    { schema: { querystring: availabilityQuerySchema } },
    async (request, reply) => {
      const { hotelId, checkIn, checkOut, guests } = request.query;
      const result = await checkAvailability.execute({
        hotelId,
        checkIn: parseDate(checkIn),
        checkOut: parseDate(checkOut),
        guests,
      });
      if (!result.ok) return sendDomainError(reply, result.error);

      return reply
        .header('Cache-Control', CACHE_CONTROL)
        .send(toAvailabilityResponse(result.value));
    },
  );
}
