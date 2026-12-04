import { describe, expect, it } from 'vitest';
import { failure, success } from '../../src/result.js';

describe('Result', () => {
  it('wraps a successful value', () => {
    const result = success(42);
    expect(result).toEqual({ ok: true, value: 42 });
  });

  it('wraps an error', () => {
    const error = new Error('boom');
    const result = failure(error);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe(error);
  });
});
