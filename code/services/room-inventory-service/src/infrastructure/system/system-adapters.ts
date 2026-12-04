import { randomBytes } from 'node:crypto';
import type { Clock, IdGenerator } from '../../application/ports.js';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

/** Short random identifiers such as HLD-7f3a9c. */
export class RandomIdGenerator implements IdGenerator {
  next(prefix: string): string {
    return `${prefix}-${randomBytes(3).toString('hex')}`;
  }
}
