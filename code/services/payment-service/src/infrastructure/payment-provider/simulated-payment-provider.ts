import { randomBytes } from 'node:crypto';
import { failure, success, type Result } from '@hotel-booking/shared-kernel';
import type { ChargeOrder, PaymentProvider } from '../../application/ports.js';
import { PaymentDeclinedError } from '../../domain/payment-errors.js';

/** Test token the simulated provider always declines. */
export const DECLINED_TOKEN = 'tok_card_declined';

/**
 * Stand-in for a real gateway (Wompi, Stripe, PayU...). It honours the same
 * port, so replacing it does not touch the domain or the use cases.
 */
export class SimulatedPaymentProvider implements PaymentProvider {
  async charge(
    order: ChargeOrder,
  ): Promise<Result<{ providerReference: string }, PaymentDeclinedError>> {
    if (order.paymentMethod.token === DECLINED_TOKEN) {
      return failure(
        new PaymentDeclinedError('The card was declined by the issuer.'),
      );
    }
    return success({
      providerReference: `sim_${randomBytes(6).toString('hex')}`,
    });
  }

  async refund(): Promise<void> {
    // The simulated provider accepts every refund the domain allows.
  }
}
