import type { FastifyError, FastifyInstance } from 'fastify';
import type { ListNotificationsUseCase } from '../../application/list-notifications.use-case.js';

const listQuerySchema = {
  type: 'object',
  required: ['bookingId'],
  properties: { bookingId: { type: 'string', minLength: 1 } },
} as const;

interface ListQuery {
  bookingId: string;
}

/** Internal query used by the front desk and by the tests. */
export function registerNotificationRoutes(
  app: FastifyInstance,
  listNotifications: ListNotificationsUseCase,
): void {
  app.get<{ Querystring: ListQuery }>(
    '/v1/notifications',
    { schema: { querystring: listQuerySchema } },
    async (request) => {
      const notifications = await listNotifications.execute(
        request.query.bookingId,
      );
      return {
        items: notifications.map((notification) => ({
          ...notification,
          sentAt: notification.sentAt.toISOString(),
        })),
      };
    },
  );

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error.validation) {
      return reply.status(400).type('application/problem+json').send({
        type: 'https://hotel-booking.example/problems/validation-error',
        title: 'Invalid request',
        status: 400,
        code: 'INVALID_REQUEST',
        detail: error.message,
      });
    }
    request.log.error(error);
    return reply.status(500).type('application/problem+json').send({
      type: 'https://hotel-booking.example/problems/internal-error',
      title: 'Internal error',
      status: 500,
      code: 'INTERNAL_ERROR',
    });
  });
}
