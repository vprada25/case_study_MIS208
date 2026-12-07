import type { MoneyDto } from '@hotel-booking/shared-kernel';
import type { Payment, PaymentStatus, Refund } from '../../domain/payment.js';

export interface PaymentResponse {
  readonly paymentId: string;
  readonly bookingId: string;
  readonly amount: MoneyDto;
  readonly refundedAmount: MoneyDto;
  readonly status: PaymentStatus;
  readonly createdAt: string;
}

export interface RefundResponse {
  readonly refundId: string;
  readonly paymentId: string;
  readonly amount: MoneyDto;
  readonly createdAt: string;
}

export const toPaymentResponse = (payment: Payment): PaymentResponse => ({
  paymentId: payment.paymentId,
  bookingId: payment.bookingId,
  amount: payment.amount.toJSON(),
  refundedAmount: payment.refundedAmount.toJSON(),
  status: payment.status,
  createdAt: payment.createdAt.toISOString(),
});

export const toRefundResponse = (refund: Refund): RefundResponse => ({
  refundId: refund.refundId,
  paymentId: refund.paymentId,
  amount: refund.amount.toJSON(),
  createdAt: refund.createdAt.toISOString(),
});
