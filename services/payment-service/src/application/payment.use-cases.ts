import {
  failure,
  success,
  type EventBus,
  type Money,
  type Result,
} from '@hotel-booking/shared-kernel';
import { Payment, type Refund } from '../domain/payment.js';
import {
  PaymentNotFoundError,
  type PaymentDeclinedError,
  type RefundNotAllowedError,
} from '../domain/payment-errors.js';
import type {
  Clock,
  IdGenerator,
  PaymentMethod,
  PaymentProvider,
  PaymentRepository,
} from './ports.js';

export interface CreatePaymentCommand {
  readonly bookingId: string;
  readonly amount: Money;
  readonly paymentMethod: PaymentMethod;
}

/** Charges a booking through the provider and announces the payment. */
export class CreatePaymentUseCase {
  constructor(
    private readonly payments: PaymentRepository,
    private readonly provider: PaymentProvider,
    private readonly eventBus: EventBus,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(
    command: CreatePaymentCommand,
  ): Promise<Result<Payment, PaymentDeclinedError>> {
    const charge = await this.provider.charge({
      reference: command.bookingId,
      amount: command.amount,
      paymentMethod: command.paymentMethod,
    });
    if (!charge.ok) return charge;

    const now = this.clock.now();
    const payment = Payment.complete({
      paymentId: this.ids.next('PAY'),
      bookingId: command.bookingId,
      amount: command.amount,
      providerReference: charge.value.providerReference,
      now,
    });
    await this.payments.save(payment);
    await this.eventBus.publish({
      eventId: this.ids.eventId(),
      eventName: 'PaymentCompleted',
      occurredOn: now,
      payload: {
        paymentId: payment.paymentId,
        bookingId: payment.bookingId,
        amount: payment.amount.toJSON(),
      },
    });
    return success(payment);
  }
}

export interface RefundPaymentCommand {
  readonly paymentId: string;
  readonly amount?: Money;
}

export type RefundPaymentError = PaymentNotFoundError | RefundNotAllowedError;

/** Refunds all or part of a payment (cancellations, saga compensation). */
export class RefundPaymentUseCase {
  constructor(
    private readonly payments: PaymentRepository,
    private readonly provider: PaymentProvider,
    private readonly eventBus: EventBus,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(
    command: RefundPaymentCommand,
  ): Promise<Result<Refund, RefundPaymentError>> {
    const payment = await this.payments.findById(command.paymentId);
    if (!payment) return failure(new PaymentNotFoundError(command.paymentId));

    const now = this.clock.now();
    const refund = payment.refund({
      refundId: this.ids.next('RFD'),
      now,
      ...(command.amount ? { amount: command.amount } : {}),
    });
    if (!refund.ok) return refund;

    await this.provider.refund(payment.providerReference, refund.value.amount);
    await this.payments.save(payment);
    await this.eventBus.publish({
      eventId: this.ids.eventId(),
      eventName: 'PaymentRefunded',
      occurredOn: now,
      payload: {
        paymentId: payment.paymentId,
        bookingId: payment.bookingId,
        refundId: refund.value.refundId,
        amount: refund.value.amount.toJSON(),
      },
    });
    return success(refund.value);
  }
}

export class GetPaymentUseCase {
  constructor(private readonly payments: PaymentRepository) {}

  async execute(
    paymentId: string,
  ): Promise<Result<Payment, PaymentNotFoundError>> {
    const payment = await this.payments.findById(paymentId);
    return payment
      ? success(payment)
      : failure(new PaymentNotFoundError(paymentId));
  }
}
