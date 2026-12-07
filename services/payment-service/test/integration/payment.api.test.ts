import { randomUUID } from 'node:crypto';
import { InMemoryEventBus } from '@hotel-booking/shared-kernel';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { FixedClock, SequentialIdGenerator } from '../support/test-doubles.js';

const chargeBody = (token = 'tok_visa_approved') => ({
  bookingId: 'BKG-20270115-0042',
  amount: { amount: 780_000, currency: 'COP' },
  paymentMethod: { type: 'CARD', token },
});

describe('payment-service API', () => {
  let app: FastifyInstance;
  let eventBus: InMemoryEventBus;

  beforeEach(() => {
    eventBus = new InMemoryEventBus();
    app = buildApp({
      clock: new FixedClock(),
      ids: new SequentialIdGenerator(),
      eventBus,
    });
  });
  afterEach(() => app.close());

  const charge = (key: string, token?: string) =>
    app.inject({
      method: 'POST',
      url: '/v1/payments',
      headers: { 'idempotency-key': key },
      payload: chargeBody(token),
    });

  const refund = (paymentId: string, key: string, payload?: object) =>
    app.inject({
      method: 'POST',
      url: `/v1/payments/${paymentId}/refunds`,
      headers: { 'idempotency-key': key },
      ...(payload ? { payload } : {}),
    });

  it('charges a booking and publishes PaymentCompleted', async () => {
    const response = await charge(randomUUID());

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({
      paymentId: 'PAY-1',
      bookingId: 'BKG-20270115-0042',
      amount: { amount: 780_000, currency: 'COP' },
      refundedAmount: { amount: 0, currency: 'COP' },
      status: 'COMPLETED',
      createdAt: '2027-01-10T15:00:00.000Z',
    });
    expect(eventBus.publishedEvents().map((e) => e.eventName)).toEqual([
      'PaymentCompleted',
    ]);
  });

  it('never charges twice for the same Idempotency-Key', async () => {
    const key = randomUUID();

    const [first, second] = await Promise.all([charge(key), charge(key)]);

    expect(second.json()).toEqual(first.json());
    expect(eventBus.publishedEvents()).toHaveLength(1);
  });

  it('answers 402 when the provider declines, also on retry', async () => {
    const key = randomUUID();

    const first = await charge(key, 'tok_card_declined');
    const retry = await charge(key, 'tok_card_declined');

    expect(first.statusCode).toBe(402);
    expect(first.headers['content-type']).toContain('application/problem+json');
    expect(first.json()).toMatchObject({ code: 'PAYMENT_DECLINED' });
    expect(retry.statusCode).toBe(402);
  });

  it('requires a UUID Idempotency-Key', async () => {
    const response = await charge('not-a-uuid');

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'INVALID_REQUEST' });
  });

  it('refunds partially and then in full, idempotently', async () => {
    const { paymentId } = (await charge(randomUUID())).json<{
      paymentId: string;
    }>();
    const key = randomUUID();

    const partial = await refund(paymentId, key, {
      amount: { amount: 280_000, currency: 'COP' },
    });
    const replay = await refund(paymentId, key, {
      amount: { amount: 280_000, currency: 'COP' },
    });
    const rest = await refund(paymentId, randomUUID());
    const payment = await app.inject({ url: `/v1/payments/${paymentId}` });

    expect(partial.statusCode).toBe(201);
    expect(replay.json()).toEqual(partial.json());
    expect(rest.json()).toMatchObject({ amount: { amount: 500_000 } });
    expect(payment.json()).toMatchObject({
      status: 'REFUNDED',
      refundedAmount: { amount: 780_000, currency: 'COP' },
    });
  });

  it('answers 409 when nothing is left to refund', async () => {
    const { paymentId } = (await charge(randomUUID())).json<{
      paymentId: string;
    }>();
    await refund(paymentId, randomUUID());

    const response = await refund(paymentId, randomUUID());

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: 'REFUND_NOT_ALLOWED' });
  });

  it('answers 404 for an unknown payment', async () => {
    const response = await app.inject({ url: '/v1/payments/PAY-404' });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: 'PAYMENT_NOT_FOUND' });
  });
});
