import type { DomainError } from '@hotel-booking/shared-kernel';
import type { FastifyError, FastifyInstance, FastifyReply } from 'fastify';

const PROBLEM_BASE = 'https://hotel-booking.example/problems/';

const STATUS_BY_CODE: Readonly<Record<string, number>> = {
  INVALID_DATE_RANGE: 400,
  GUESTS_EXCEED_CAPACITY: 400,
  HOTEL_NOT_FOUND: 404,
  ROOM_TYPE_NOT_FOUND: 404,
  HOLD_NOT_FOUND: 404,
  ROOM_NOT_AVAILABLE: 409,
  HOLD_NOT_ACTIVE: 409,
};

const TITLE_BY_STATUS: Readonly<Record<number, string>> = {
  400: 'Invalid request',
  404: 'Resource not found',
  409: 'Conflict with the current state',
  500: 'Internal error',
};

interface Problem {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly code: string;
  readonly detail?: string;
}

function sendProblem(reply: FastifyReply, problem: Problem): FastifyReply {
  return reply
    .status(problem.status)
    .type('application/problem+json')
    .send(problem);
}

const slug = (code: string): string => code.toLowerCase().replaceAll('_', '-');

/** Maps a business rule violation to an RFC 9457 problem response. */
export function sendDomainError(
  reply: FastifyReply,
  error: DomainError,
): FastifyReply {
  const status = STATUS_BY_CODE[error.code] ?? 500;
  return sendProblem(reply, {
    type: `${PROBLEM_BASE}${slug(error.code)}`,
    title: TITLE_BY_STATUS[status] ?? 'Error',
    status,
    code: error.code,
    detail: error.message,
  });
}

/** Contract validation errors and unexpected failures as problems too. */
export function registerProblemHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error.validation) {
      return sendProblem(reply, {
        type: `${PROBLEM_BASE}validation-error`,
        title: TITLE_BY_STATUS[400] ?? 'Invalid request',
        status: 400,
        code: 'INVALID_REQUEST',
        detail: error.message,
      });
    }
    request.log.error(error);
    return sendProblem(reply, {
      type: `${PROBLEM_BASE}internal-error`,
      title: TITLE_BY_STATUS[500] ?? 'Internal error',
      status: 500,
      code: 'INTERNAL_ERROR',
    });
  });
}
