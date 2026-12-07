import { describe, expect, it } from 'vitest';
import { FixedWindowRateLimiter } from '../../src/infrastructure/security/rate-limiter.js';

describe('FixedWindowRateLimiter', () => {
  const policy = { limit: 2, windowMs: 1_000 };

  it('allows up to the limit and rejects the rest of the window', () => {
    const limiter = new FixedWindowRateLimiter(policy);
    expect(limiter.consume('a', 0).remaining).toBe(1);
    expect(limiter.consume('a', 100).allowed).toBe(true);
    const third = limiter.consume('a', 200);
    expect(third).toEqual({
      allowed: false,
      limit: 2,
      remaining: 0,
      resetSeconds: 1,
    });
  });

  it('starts a new window once the previous one ends', () => {
    const limiter = new FixedWindowRateLimiter(policy);
    limiter.consume('a', 0);
    limiter.consume('a', 0);
    expect(limiter.consume('a', 1_000).allowed).toBe(true);
  });

  it('counts every client separately', () => {
    const limiter = new FixedWindowRateLimiter(policy);
    limiter.consume('a', 0);
    limiter.consume('a', 0);
    expect(limiter.consume('b', 0).allowed).toBe(true);
  });
});
