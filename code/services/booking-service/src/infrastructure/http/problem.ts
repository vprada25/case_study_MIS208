import type { DomainError } from '@hotel-booking/shared-kernel';
import type { FastifyError, FastifyInstance } from 'fastify';
import type { BookingError } from '../../domain/booking-errors.js';

const PROBLEM_BASE = 'https://hotel-booking.example/problems/';

const STATUS_BY_CODE: Readonly<Record<string, number>> = {
  INVALID_REQUEST: 400,
  INVALID_DATE_RANGE: 400,
  GUESTS_EXCEED_CAPACITY: 400,
  HOTEL_NOT_FOUND: 400,
  ROOM_TYPE_NOT_FOUND: 400,
  PAYMENT_DECLINED: 402,
  BOOKING_NOT_FOUND: 404,
  ROOM_NOT_AVAILABLE: 409,
  HOLD_NOT_ACTIVE: 409,
  BOOKING_NOT_CANCELLABLE: 409,
  DEPENDENCY_UNAVAILABLE: 503,
};

const TITLE_BY_STATUS: Readonly<Record<number, string>> = {
  400: 'Invalid request',
  402: 'Payment declined',
  404: 'Resource not found',
  409: 'Conflict with the current state',
  500: 'Internal error',
  503: 'Dependency unavailable',
};

export interface Problem {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly code: string;
  readonly detail?: string;
  readonly bookingId?: string;
}

const slug = (code: string): string => code.toLowerCase().replaceAll('_', '-');

/** RFC 9457 problem; includes the id of a booking that ended FAILED. */
export function toProblem(error: BookingError | DomainError): Problem {
  const status = STATUS_BY_CODE[error.code] ?? 500;
  const bookingId = 'bookingId' in error ? error.bookingId : undefined;
  return {
    type: `${PROBLEM_BASE}${slug(error.code)}`,
    title: TITLE_BY_STATUS[status] ?? 'Error',
    status,
    code: error.code,
    detail: error.message,
    ...(bookingId ? { bookingId } : {}),
  };
}

/** Contract validation errors and unexpected failures as problems too. */
export function registerProblemHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError, request, reply) => {
    const problem: Problem = error.validation
      ? {
          type: `${PROBLEM_BASE}validation-error`,
          title: 'Invalid request',
          status: 400,
          code: 'INVALID_REQUEST',
          detail: error.message,
        }
      : {
          type: `${PROBLEM_BASE}internal-error`,
          title: 'Internal error',
          status: 500,
          code: 'INTERNAL_ERROR',
        };
    if (problem.status === 500) request.log.error(error);
    return reply
      .status(problem.status)
      .type('application/problem+json')
      .send(problem);
  });
}
