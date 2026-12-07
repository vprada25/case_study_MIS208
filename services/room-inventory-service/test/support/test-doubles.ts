import type { Clock, IdGenerator } from '../../src/application/ports.js';

/** Clock whose time only moves when the test says so. */
export class ManualClock implements Clock {
  private current: Date;

  constructor(iso: string) {
    this.current = new Date(iso);
  }

  now(): Date {
    return new Date(this.current);
  }

  advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }
}

/** Predictable identifiers: HLD-1, HLD-2, ... */
export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  next(prefix: string): string {
    this.counter += 1;
    return `${prefix}-${this.counter}`;
  }
}

export const utcDate = (value: string): Date =>
  new Date(`${value}T00:00:00.000Z`);
