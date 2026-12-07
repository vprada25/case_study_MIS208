import { randomBytes, randomUUID } from 'node:crypto';
import type { Clock, IdGenerator } from '../../application/ports.js';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

/** Short random identifiers such as PAY-91b2e0; UUIDs for events. */
export class RandomIdGenerator implements IdGenerator {
  next(prefix: string): string {
    return `${prefix}-${randomBytes(3).toString('hex')}`;
  }

  eventId(): string {
    return randomUUID();
  }
}
