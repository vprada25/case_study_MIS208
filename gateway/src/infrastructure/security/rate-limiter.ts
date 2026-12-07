export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly limit: number;
  readonly remaining: number;
  /** Seconds until the current window ends. */
  readonly resetSeconds: number;
}

export interface RateLimitPolicy {
  /** Requests allowed per client in each window. */
  readonly limit: number;
  readonly windowMs: number;
}

/**
 * Fixed-window counter per client, kept in memory. With several gateway
 * instances the counters would move to a shared store such as Redis.
 */
export class FixedWindowRateLimiter {
  private readonly windows = new Map<
    string,
    { startedAt: number; count: number }
  >();

  constructor(private readonly policy: RateLimitPolicy) {}

  consume(clientKey: string, nowMs: number): RateLimitDecision {
    let window = this.windows.get(clientKey);
    if (!window || nowMs - window.startedAt >= this.policy.windowMs) {
      window = { startedAt: nowMs, count: 0 };
      this.windows.set(clientKey, window);
      this.evictExpired(nowMs);
    }
    window.count += 1;
    const resetSeconds = Math.ceil(
      (window.startedAt + this.policy.windowMs - nowMs) / 1000,
    );
    return {
      allowed: window.count <= this.policy.limit,
      limit: this.policy.limit,
      remaining: Math.max(0, this.policy.limit - window.count),
      resetSeconds,
    };
  }

  private evictExpired(nowMs: number): void {
    if (this.windows.size < 10_000) return;
    for (const [key, window] of this.windows) {
      if (nowMs - window.startedAt >= this.policy.windowMs) {
        this.windows.delete(key);
      }
    }
  }
}
