import {
  failure,
  Money,
  success,
  type Result,
} from '@hotel-booking/shared-kernel';
import { RefundNotAllowedError } from './payment-errors.js';

export type PaymentStatus = 'COMPLETED' | 'PARTIALLY_REFUNDED' | 'REFUNDED';

export interface Refund {
  readonly refundId: string;
  readonly paymentId: string;
  readonly amount: Money;
  readonly createdAt: Date;
}

export interface CompletePaymentProps {
  readonly paymentId: string;
  readonly bookingId: string;
  readonly amount: Money;
  readonly providerReference: string;
  readonly now: Date;
}

export interface RefundProps {
  readonly refundId: string;
  /** Omitted: refund everything that has not been refunded yet. */
  readonly amount?: Money;
  readonly now: Date;
}

/** A charge accepted by the provider, and the refunds made against it. */
export class Payment {
  private readonly refunds: Refund[] = [];

  private constructor(
    readonly paymentId: string,
    readonly bookingId: string,
    readonly amount: Money,
    readonly providerReference: string,
    readonly createdAt: Date,
  ) {}

  static complete(props: CompletePaymentProps): Payment {
    return new Payment(
      props.paymentId,
      props.bookingId,
      props.amount,
      props.providerReference,
      props.now,
    );
  }

  get refundedAmount(): Money {
    return this.refunds.reduce(
      (total, refund) => total.plus(refund.amount),
      Money.of(0, this.amount.currency),
    );
  }

  get refundableAmount(): Money {
    return this.amount.minus(this.refundedAmount);
  }

  get status(): PaymentStatus {
    if (this.refunds.length === 0) return 'COMPLETED';
    return this.refundableAmount.isZero() ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
  }

  /** Business rule: never refund more than what is left of the charge. */
  refund(props: RefundProps): Result<Refund, RefundNotAllowedError> {
    const remaining = this.refundableAmount;
    const amount = props.amount ?? remaining;

    if (amount.currency !== this.amount.currency) {
      return failure(
        new RefundNotAllowedError(
          `The payment was made in ${this.amount.currency}.`,
        ),
      );
    }
    if (amount.isZero() || amount.amount > remaining.amount) {
      return failure(
        new RefundNotAllowedError(
          `Refundable amount is ${remaining.amount} ${remaining.currency}.`,
        ),
      );
    }

    const refund: Refund = {
      refundId: props.refundId,
      paymentId: this.paymentId,
      amount,
      createdAt: props.now,
    };
    this.refunds.push(refund);
    return success(refund);
  }
}
