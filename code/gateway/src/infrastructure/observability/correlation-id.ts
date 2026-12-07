import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const CORRELATION_HEADER = 'x-correlation-id';

const VALID_ID = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Reuses the caller's correlation id when it is well formed and creates a
 * new one otherwise. Fastify uses it as the request id, so every log line
 * of the request carries it.
 */
export function correlationIdOf(request: IncomingMessage): string {
  const received = request.headers[CORRELATION_HEADER];
  return typeof received === 'string' && VALID_ID.test(received)
    ? received
    : randomUUID();
}
