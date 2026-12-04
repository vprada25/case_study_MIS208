import { InMemoryEventBus } from '@hotel-booking/shared-kernel';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import {
  cancelledEvent,
  confirmedEvent,
  FakeEmailSender,
  FixedClock,
  SequentialIdGenerator,
} from '../support/test-doubles.js';

describe('notification-service', () => {
  let app: FastifyInstance;
  let eventBus: InMemoryEventBus;
  let sender: FakeEmailSender;

  beforeEach(() => {
    eventBus = new InMemoryEventBus();
    sender = new FakeEmailSender();
    app = buildApp({
      eventBus,
      emailSender: sender,
      clock: new FixedClock(),
      ids: new SequentialIdGenerator(),
    });
  });
  afterEach(() => app.close());

  it('reacts to booking events published on the bus', async () => {
    await eventBus.publish(confirmedEvent());
    await eventBus.publish(cancelledEvent(true));

    const response = await app.inject({
      url: '/v1/notifications?bookingId=BKG-20270115-0001',
    });

    expect(sender.sent.map((message) => message.subject)).toEqual([
      'Reserva BKG-20270115-0001 confirmada',
      'Reserva BKG-20270115-0001 cancelada',
    ]);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      items: [
        { eventName: 'BookingConfirmed', sentAt: '2027-01-10T15:00:05.000Z' },
        { eventName: 'BookingCancelled' },
      ],
    });
  });

  it('ignores events it is not subscribed to', async () => {
    await eventBus.publish({
      ...confirmedEvent(),
      eventName: 'PaymentCompleted',
    });

    expect(sender.sent).toEqual([]);
  });

  it('requires the bookingId to list notifications', async () => {
    const response = await app.inject({ url: '/v1/notifications' });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'INVALID_REQUEST' });
  });
});
