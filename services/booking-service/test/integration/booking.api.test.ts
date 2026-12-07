import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import {
  fail,
  FakeInventory,
  FakePayments,
  ManualClock,
  rejected,
  SequentialIdGenerator,
  unavailable,
} from '../support/test-doubles.js';

const requestBody = {
  hotelId: 'HTL-BOG-01',
  roomTypeId: 'DOUBLE-STD',
  checkIn: '2027-01-15',
  checkOut: '2027-01-18',
  guests: 2,
  customer: { fullName: 'Ana Gómez', email: 'ana.gomez@example.com' },
  paymentMethod: { type: 'CARD', token: 'tok_visa_approved' },
};

describe('booking-service API', () => {
  let app: FastifyInstance;
  let inventory: FakeInventory;
  let payments: FakePayments;

  beforeEach(() => {
    inventory = new FakeInventory();
    payments = new FakePayments();
    app = buildApp({
      clock: new ManualClock(),
      ids: new SequentialIdGenerator(),
      inventory,
      payments,
    });
  });
  afterEach(() => app.close());

  const book = (key = randomUUID(), payload: object = requestBody) =>
    app.inject({
      method: 'POST',
      url: '/v1/bookings',
      headers: { 'idempotency-key': key },
      payload,
    });

  it('creates a CONFIRMED booking with a Location header', async () => {
    const response = await book();

    expect(response.statusCode).toBe(201);
    expect(response.headers['location']).toBe('/v1/bookings/BKG-20270115-0001');
    expect(response.json()).toEqual({
      bookingId: 'BKG-20270115-0001',
      status: 'CONFIRMED',
      hotelId: 'HTL-BOG-01',
      roomTypeId: 'DOUBLE-STD',
      roomNumber: '305',
      checkIn: '2027-01-15',
      checkOut: '2027-01-18',
      nights: 3,
      guests: 2,
      customer: { fullName: 'Ana Gómez', email: 'ana.gomez@example.com' },
      totalPrice: { amount: 780_000, currency: 'COP' },
      paymentId: 'PAY-1',
      createdAt: '2027-01-10T15:00:00.000Z',
    });
  });

  it('runs the saga once for a repeated Idempotency-Key', async () => {
    const key = randomUUID();

    const [first, second] = await Promise.all([book(key), book(key)]);

    expect(second.json()).toEqual(first.json());
    expect(second.headers['location']).toBe(first.headers['location']);
    expect(payments.calls).toHaveLength(1);
  });

  it('answers 402 with the id of the FAILED booking', async () => {
    payments.onCharge = fail(rejected('PAYMENT_DECLINED'));

    const response = await book();
    const stored = await app.inject({
      url: '/v1/bookings/BKG-20270115-0001',
    });

    expect(response.statusCode).toBe(402);
    expect(response.headers['content-type']).toContain(
      'application/problem+json',
    );
    expect(response.json()).toMatchObject({
      type: 'https://hotel-booking.example/problems/payment-declined',
      code: 'PAYMENT_DECLINED',
      bookingId: 'BKG-20270115-0001',
    });
    expect(stored.json()).toMatchObject({
      status: 'FAILED',
      failureReason: 'PAYMENT_DECLINED',
    });
  });

  it.each([
    ['ROOM_NOT_AVAILABLE', 409],
    ['GUESTS_EXCEED_CAPACITY', 400],
    ['HOTEL_NOT_FOUND', 400],
  ])('maps the inventory rejection %s to %i', async (code, status) => {
    inventory.onHold = fail(rejected(code));

    const response = await book();

    expect(response.statusCode).toBe(status);
    expect(response.json()).toMatchObject({ code });
  });

  it('answers 503 and lets the client retry with the same key', async () => {
    const key = randomUUID();
    inventory.onHold = fail(unavailable());

    const first = await book(key);
    inventory.onHold = new FakeInventory().onHold;
    const retry = await book(key);

    expect(first.statusCode).toBe(503);
    expect(retry.statusCode).toBe(201);
  });

  it('validates the request against the contract', async () => {
    const missingKey = await app.inject({
      method: 'POST',
      url: '/v1/bookings',
      payload: requestBody,
    });
    const badGuests = await book(randomUUID(), { ...requestBody, guests: 0 });

    expect(missingKey.statusCode).toBe(400);
    expect(badGuests.json()).toMatchObject({ code: 'INVALID_REQUEST' });
  });

  it('cancels a booking with or without a reason', async () => {
    await book();

    const cancelled = await app.inject({
      method: 'POST',
      url: '/v1/bookings/BKG-20270115-0001/cancel',
      payload: { reason: 'Change of plans' },
    });
    const again = await app.inject({
      method: 'POST',
      url: '/v1/bookings/BKG-20270115-0001/cancel',
    });

    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json()).toMatchObject({
      status: 'CANCELLED',
      cancellationReason: 'Change of plans',
    });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ code: 'BOOKING_NOT_CANCELLABLE' });
  });

  it('answers 404 for an unknown booking', async () => {
    const response = await app.inject({ url: '/v1/bookings/BKG-X' });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: 'BOOKING_NOT_FOUND' });
  });
});
