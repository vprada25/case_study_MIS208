import { setTimeout as delay } from 'node:timers/promises';

export interface JsonHttpClientOptions {
  /** Maximum wait for each attempt. */
  readonly timeoutMs: number;
  /** Extra attempts after a network error or a 5xx answer. */
  readonly retries: number;
  /** Wait before the first retry; doubles on every retry. */
  readonly retryDelayMs: number;
}

export const DEFAULT_HTTP_OPTIONS: JsonHttpClientOptions = {
  timeoutMs: 2_000,
  retries: 2,
  retryDelayMs: 100,
};

export type HttpOutcome =
  | {
      readonly kind: 'response';
      readonly status: number;
      readonly body: unknown;
    }
  | { readonly kind: 'unreachable'; readonly reason: string };

export interface JsonRequest {
  readonly method: 'GET' | 'POST' | 'DELETE';
  readonly path: string;
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
}

/**
 * Minimal JSON client over fetch with a timeout per attempt and retries
 * with exponential backoff. Only used for idempotent operations (all of
 * them carry an idempotency key or are idempotent by design), so a retry
 * never duplicates an effect.
 */
export class JsonHttpClient {
  constructor(
    private readonly baseUrl: string,
    private readonly options: JsonHttpClientOptions = DEFAULT_HTTP_OPTIONS,
  ) {}

  async send(request: JsonRequest): Promise<HttpOutcome> {
    let outcome: HttpOutcome = { kind: 'unreachable', reason: 'not sent' };
    for (let attempt = 0; attempt <= this.options.retries; attempt += 1) {
      if (attempt > 0) {
        await delay(this.options.retryDelayMs * 2 ** (attempt - 1));
      }
      outcome = await this.attempt(request);
      const retryable = outcome.kind === 'unreachable' || outcome.status >= 500;
      if (!retryable) return outcome;
    }
    return outcome;
  }

  private async attempt(request: JsonRequest): Promise<HttpOutcome> {
    const hasBody = request.body !== undefined;
    try {
      const response = await fetch(new URL(request.path, this.baseUrl), {
        method: request.method,
        headers: {
          accept: 'application/json',
          ...(hasBody ? { 'content-type': 'application/json' } : {}),
          ...request.headers,
        },
        ...(hasBody ? { body: JSON.stringify(request.body) } : {}),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      const text = await response.text();
      return {
        kind: 'response',
        status: response.status,
        body: text ? (JSON.parse(text) as unknown) : undefined,
      };
    } catch (error) {
      return {
        kind: 'unreachable',
        reason: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
