import { Money } from '@hotel-booking/shared-kernel';
import { describe, expect, it } from 'vitest';
import { Payment } from '../../src/domain/payment.js';
import { RefundNotAllowedError } from '../../src/domain/payment-errors.js';

const now = new Date('2027-01-10T15:00:00.000Z');
const cop = (amount: number): Money => Money.of(amount, 'COP');

const completedPayment = (): Payment =>
  Payment.complete({
    paymentId: 'PAY-1',
    bookingId: 'BKG-20270115-0042',
    amount: cop(780_000),
    providerReference: 'sim_1',
    now,
  });

describe('Payment', () => {
  it('starts COMPLETED with nothing refunded', () => {
    const payment = completedPayment();

    expect(payment.status).toBe('COMPLETED');
    expect(payment.refundedAmount.isZero()).toBe(true);
  });

  it('becomes PARTIALLY_REFUNDED and then REFUNDED', () => {
    const payment = completedPayment();

    payment.refund({ refundId: 'RFD-1', amount: cop(280_000), now });
    expect(payment.status).toBe('PARTIALLY_REFUNDED');

    const rest = payment.refund({ refundId: 'RFD-2', now });
    expect(rest.ok && rest.value.amount.amount).toBe(500_000);
    expect(payment.status).toBe('REFUNDED');
  });

  it.each([
    ['more than what is left', cop(780_001)],
    ['zero', cop(0)],
    ['another currency', Money.of(10, 'USD')],
  ])('refuses to refund %s', (_label, amount) => {
    const result = completedPayment().refund({
      refundId: 'RFD-1',
      amount,
      now,
    });

    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toBeInstanceOf(RefundNotAllowedError);
  });

  it('refuses any refund once fully refunded', () => {
    const payment = completedPayment();
    payment.refund({ refundId: 'RFD-1', now });

    expect(payment.refund({ refundId: 'RFD-2', now }).ok).toBe(false);
  });
});
