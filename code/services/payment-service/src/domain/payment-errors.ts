import { DomainError } from '@hotel-booking/shared-kernel';

export class PaymentDeclinedError extends DomainError {
  readonly code = 'PAYMENT_DECLINED';
}

export class PaymentNotFoundError extends DomainError {
  readonly code = 'PAYMENT_NOT_FOUND';

  constructor(paymentId: string) {
    super(`Payment ${paymentId} does not exist.`);
  }
}

export class RefundNotAllowedError extends DomainError {
  readonly code = 'REFUND_NOT_ALLOWED';
}
