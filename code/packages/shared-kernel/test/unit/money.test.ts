import { describe, expect, it } from 'vitest';
import { InvalidMoneyError, Money } from '../../src/money.js';

describe('Money', () => {
  it('multiplies the amount and keeps the currency', () => {
    const nightlyRate = Money.of(260_000, 'COP');

    expect(nightlyRate.times(3).toJSON()).toEqual({
      amount: 780_000,
      currency: 'COP',
    });
  });

  it('rounds to two decimals to avoid floating point noise', () => {
    // 10.1 * 3 is 30.299999999999997 in IEEE 754
    expect(Money.of(10.1, 'USD').times(3).amount).toBe(30.3);
  });

  it('compares by value', () => {
    expect(Money.of(5, 'USD').equals(Money.of(5, 'USD'))).toBe(true);
    expect(Money.of(5, 'USD').equals(Money.of(5, 'EUR'))).toBe(false);
  });

  it.each([
    [-1, 'COP'],
    [Number.NaN, 'COP'],
    [10, 'cop'],
    [10, 'PESOS'],
  ])('rejects amount %s with currency %s', (amount, currency) => {
    expect(() => Money.of(amount, currency)).toThrow(InvalidMoneyError);
  });
});
