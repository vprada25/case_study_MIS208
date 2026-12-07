import type { Clock, IdGenerator } from '../../src/application/ports.js';

export class FixedClock implements Clock {
  constructor(private readonly iso = '2027-01-10T15:00:00.000Z') {}

  now(): Date {
    return new Date(this.iso);
  }
}

/** Predictable identifiers: PAY-1, RFD-2, ... and evt-1, evt-2, ... */
export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;
  private events = 0;

  next(prefix: string): string {
    this.counter += 1;
    return `${prefix}-${this.counter}`;
  }

  eventId(): string {
    this.events += 1;
    return `evt-${this.events}`;
  }
}
