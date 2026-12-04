import { describe, expect, it } from 'vitest';
import { deterministicUuid } from '../../src/infrastructure/gateways/idempotency-keys.js';

const UUID_V5 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('deterministicUuid', () => {
  it('returns the same version 5 UUID for the same operation', () => {
    const key = deterministicUuid('charge:BKG-20270115-0001');

    expect(key).toMatch(UUID_V5);
    expect(deterministicUuid('charge:BKG-20270115-0001')).toBe(key);
  });

  it('returns different keys for different operations', () => {
    expect(deterministicUuid('charge:BKG-20270115-0001')).not.toBe(
      deterministicUuid('refund:BKG-20270115-0001'),
    );
  });
});
