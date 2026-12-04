import type { PaymentRepository } from '../../application/ports.js';
import type { Payment } from '../../domain/payment.js';

export class InMemoryPaymentRepository implements PaymentRepository {
  private readonly payments = new Map<string, Payment>();

  async save(payment: Payment): Promise<void> {
    this.payments.set(payment.paymentId, payment);
  }

  async findById(paymentId: string): Promise<Payment | undefined> {
    return this.payments.get(paymentId);
  }
}
