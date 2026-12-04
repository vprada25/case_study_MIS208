import { failure, type Result } from '@hotel-booking/shared-kernel';
import {
  DependencyUnavailableError,
  RemoteRejectionError,
  type BookingError,
} from '../../domain/booking-errors.js';
import type { HttpOutcome } from './json-http-client.js';

interface ProblemBody {
  readonly code?: unknown;
  readonly detail?: unknown;
}

/**
 * Translates a non-successful answer of a participant. Business rejections
 * the booking contract knows keep their code; anything else (5xx, network,
 * unexpected 4xx) means the dependency could not do its part.
 */
export function toRemoteFailure(
  service: string,
  outcome: HttpOutcome,
  businessCodes: ReadonlySet<string>,
): Result<never, BookingError> {
  if (outcome.kind === 'unreachable') {
    return failure(
      new DependencyUnavailableError(`${service}: ${outcome.reason}`),
    );
  }
  const problem = (outcome.body ?? {}) as ProblemBody;
  const code = typeof problem.code === 'string' ? problem.code : undefined;
  const detail = typeof problem.detail === 'string' ? problem.detail : '';
  if (outcome.status < 500 && code && businessCodes.has(code)) {
    return failure(new RemoteRejectionError(code, detail));
  }
  return failure(
    new DependencyUnavailableError(
      `${service} answered ${outcome.status} ${code ?? ''}`.trim(),
    ),
  );
}

export const isSuccess = (outcome: HttpOutcome): boolean =>
  outcome.kind === 'response' && outcome.status >= 200 && outcome.status < 300;
