import { randomBytes } from 'node:crypto';
import type { Clock, IdGenerator } from '../../application/ports.js';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

/** Short random identifiers such as NTF-91b2e0. */
export class RandomIdGenerator implements IdGenerator {
  next(prefix: string): string {
    return `${prefix}-${randomBytes(3).toString('hex')}`;
  }
}
