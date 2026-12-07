import { randomBytes, randomUUID } from 'node:crypto';
import type { Clock, IdGenerator } from '../../application/ports.js';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

export class RandomIdGenerator implements IdGenerator {
  /** BKG-20270115-3F9A2C: check-in date plus 24 random bits. */
  bookingId(checkIn: Date): string {
    const day = checkIn.toISOString().slice(0, 10).replaceAll('-', '');
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    return `BKG-${day}-${suffix}`;
  }

  eventId(): string {
    return randomUUID();
  }
}
