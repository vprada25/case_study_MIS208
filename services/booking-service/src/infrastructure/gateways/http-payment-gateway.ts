import {
  Money,
  success,
  type MoneyDto,
  type Result,
} from '@hotel-booking/shared-kernel';
import type { PaymentGateway } from '../../application/ports.js';
import type { BookingError } from '../../domain/booking-errors.js';
import type { ChargeRequest } from '../../domain/booking.js';
import { deterministicUuid } from './idempotency-keys.js';
import type { JsonHttpClient } from './json-http-client.js';
import { isSuccess, toRemoteFailure } from './remote-errors.js';

const SERVICE = 'payment-service';
const BUSINESS_CODES: ReadonlySet<string> = new Set(['PAYMENT_DECLINED']);

/** Adapter for the operations of payment-service (Activity 10). */
export class HttpPaymentGateway implements PaymentGateway {
  constructor(private readonly http: JsonHttpClient) {}

  async charge(
    request: ChargeRequest,
  ): Promise<Result<{ paymentId: string }, BookingError>> {
    const outcome = await this.http.send({
      method: 'POST',
      path: '/v1/payments',
      headers: {
        'idempotency-key': deterministicUuid(`charge:${request.bookingId}`),
      },
      body: {
        bookingId: request.bookingId,
        amount: request.amount.toJSON(),
        paymentMethod: request.paymentMethod,
      },
    });
    if (!isSuccess(outcome) || outcome.kind !== 'response') {
      return toRemoteFailure(SERVICE, outcome, BUSINESS_CODES);
    }
    const { paymentId } = outcome.body as { paymentId: string };
    return success({ paymentId });
  }

  async refund(
    paymentId: string,
  ): Promise<Result<{ amount: Money }, BookingError>> {
    const outcome = await this.http.send({
      method: 'POST',
      path: `/v1/payments/${encodeURIComponent(paymentId)}/refunds`,
      headers: { 'idempotency-key': deterministicUuid(`refund:${paymentId}`) },
      body: {},
    });
    if (!isSuccess(outcome) || outcome.kind !== 'response') {
      return toRemoteFailure(SERVICE, outcome, BUSINESS_CODES);
    }
    const { amount } = outcome.body as { amount: MoneyDto };
    return success({ amount: Money.of(amount.amount, amount.currency) });
  }
}
