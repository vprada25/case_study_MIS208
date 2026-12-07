import type { FastifyError, FastifyInstance, FastifyReply } from 'fastify';

const PROBLEM_BASE = 'https://hotel-booking.example/problems/';

const TITLE_BY_STATUS: Readonly<Record<number, string>> = {
  401: 'Authentication required',
  404: 'Resource not found',
  429: 'Too many requests',
  500: 'Internal error',
  502: 'Bad gateway',
  503: 'Dependency unavailable',
  504: 'Gateway timeout',
};

export interface Problem {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly code: string;
  readonly detail?: string;
}

const slug = (code: string): string => code.toLowerCase().replaceAll('_', '-');

export function problem(
  status: number,
  code: string,
  detail?: string,
): Problem {
  return {
    type: `${PROBLEM_BASE}${slug(code)}`,
    title: TITLE_BY_STATUS[status] ?? 'Error',
    status,
    code,
    ...(detail ? { detail } : {}),
  };
}

/** Sends an RFC 9457 problem, the same format the services use. */
export function sendProblem(
  reply: FastifyReply,
  status: number,
  code: string,
  detail?: string,
): FastifyReply {
  return reply
    .status(status)
    .type('application/problem+json')
    .send(problem(status, code, detail));
}

export function registerProblemHandler(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) =>
    sendProblem(
      reply,
      404,
      'ROUTE_NOT_FOUND',
      `${request.method} ${request.url} is not published by the gateway`,
    ),
  );
  app.setErrorHandler((error: FastifyError, request, reply) => {
    request.log.error(error);
    return sendProblem(reply, 500, 'INTERNAL_ERROR');
  });
}
