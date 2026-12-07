import type {
  Clock,
  EmailMessage,
  EmailSender,
  IdGenerator,
} from '../../src/application/ports.js';

export class FixedClock implements Clock {
  now(): Date {
    return new Date('2027-01-10T15:00:05.000Z');
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  next(prefix: string): string {
    this.counter += 1;
    return `${prefix}-${this.counter}`;
  }
}

/** Keeps the e-mails instead of sending them; can simulate an outage. */
export class FakeEmailSender implements EmailSender {
  readonly sent: EmailMessage[] = [];
  failing = false;

  async send(message: EmailMessage): Promise<void> {
    if (this.failing) throw new Error('SMTP server unavailable');
    this.sent.push(message);
  }
}

const customer = { fullName: 'Ana Gómez', email: 'ana.gomez@example.com' };

export const confirmedEvent = (eventId = 'evt-1') =>
  ({
    eventId,
    eventName: 'BookingConfirmed',
    occurredOn: new Date('2027-01-10T15:00:00.000Z'),
    payload: {
      bookingId: 'BKG-20270115-0001',
      hotelId: 'HTL-BOG-01',
      roomTypeId: 'DOUBLE-STD',
      roomNumber: '305',
      checkIn: '2027-01-15',
      checkOut: '2027-01-18',
      nights: 3,
      guests: 2,
      customer,
      totalPrice: { amount: 780_000, currency: 'COP' },
      paymentId: 'PAY-1',
    },
  }) as const;

export const cancelledEvent = (refunded: boolean) =>
  ({
    eventId: `evt-cancel-${refunded}`,
    eventName: 'BookingCancelled',
    occurredOn: new Date('2027-01-11T09:00:00.000Z'),
    payload: {
      bookingId: 'BKG-20270115-0001',
      hotelId: 'HTL-BOG-01',
      checkIn: '2027-01-15',
      customer,
      refunded,
      refundAmount: refunded ? { amount: 780_000, currency: 'COP' } : null,
      reason: null,
    },
  }) as const;

export const failedEvent = (reason: string) =>
  ({
    eventId: `evt-failed-${reason}`,
    eventName: 'BookingFailed',
    occurredOn: new Date('2027-01-10T15:00:00.000Z'),
    payload: {
      bookingId: 'BKG-20270115-0002',
      hotelId: 'HTL-BOG-01',
      roomTypeId: 'DOUBLE-STD',
      checkIn: '2027-01-15',
      checkOut: '2027-01-18',
      customer,
      reason,
    },
  }) as const;
