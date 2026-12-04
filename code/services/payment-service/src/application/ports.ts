import type { Money, Result } from '@hotel-booking/shared-kernel';
import type { Payment } from '../domain/payment.js';
import type { PaymentDeclinedError } from '../domain/payment-errors.js';

export interface PaymentMethod {
  readonly type: 'CARD';
  /** Token issued by the provider; the card number never reaches us. */
  readonly token: string;
}

export interface ChargeOrder {
  readonly reference: string;
  readonly amount: Money;
  readonly paymentMethod: PaymentMethod;
}

/** External payment gateway (simulated in development). */
export interface PaymentProvider {
  charge(
    order: ChargeOrder,
  ): Promise<Result<{ providerReference: string }, PaymentDeclinedError>>;
  refund(providerReference: string, amount: Money): Promise<void>;
}

export interface PaymentRepository {
  save(payment: Payment): Promise<void>;
  findById(paymentId: string): Promise<Payment | undefined>;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(prefix: string): string;
  eventId(): string;
}
