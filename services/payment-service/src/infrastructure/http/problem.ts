import type { DomainError } from '@hotel-booking/shared-kernel';
import type { FastifyError, FastifyInstance } from 'fastify';

const PROBLEM_BASE = 'https://hotel-booking.example/problems/';

const STATUS_BY_CODE: Readonly<Record<string, number>> = {
  PAYMENT_DECLINED: 402,
  PAYMENT_NOT_FOUND: 404,
  REFUND_NOT_ALLOWED: 409,
};

const TITLE_BY_STATUS: Readonly<Record<number, string>> = {
  400: 'Invalid request',
  402: 'Payment declined',
  404: 'Resource not found',
  409: 'Conflict with the current state',
  500: 'Internal error',
};

export interface Problem {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly code: string;
  readonly detail?: string;
}

const slug = (code: string): string => code.toLowerCase().replaceAll('_', '-');

/** RFC 9457 problem for a business rule violation. */
export function toProblem(error: DomainError): Problem {
  const status = STATUS_BY_CODE[error.code] ?? 500;
  return {
    type: `${PROBLEM_BASE}${slug(error.code)}`,
    title: TITLE_BY_STATUS[status] ?? 'Error',
    status,
    code: error.code,
    detail: error.message,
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
