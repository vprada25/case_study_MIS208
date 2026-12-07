import { describe, expect, it } from 'vitest';
import {
  IdempotentExecutor,
  InMemoryIdempotencyStore,
} from '../../src/idempotency.js';
import { InMemoryEventBus } from '../../src/in-memory-event-bus.js';
import { KeyedLock } from '../../src/keyed-lock.js';

describe('IdempotentExecutor', () => {
  it('runs the command once per key, even for concurrent retries', async () => {
    const executor = new IdempotentExecutor<number>(
      new InMemoryIdempotencyStore(),
    );
    let runs = 0;
    const command = async () => {
      runs += 1;
      return runs;
    };

    const outcomes = await Promise.all([
      executor.execute('key-1', command),
      executor.execute('key-1', command),
      executor.execute('key-2', command),
    ]);

    expect(runs).toBe(2);
    expect(outcomes[0]).toBe(outcomes[1]);
  });

  it('does not store outcomes rejected by the policy', async () => {
    const executor = new IdempotentExecutor<string>(
      new InMemoryIdempotencyStore(),
      (outcome) => outcome !== 'temporary failure',
    );
    let attempt = 0;
    const command = async () =>
      ++attempt === 1 ? 'temporary failure' : 'done';

    expect(await executor.execute('key', command)).toBe('temporary failure');
    expect(await executor.execute('key', command)).toBe('done');
    expect(await executor.execute('key', command)).toBe('done');
  });
});

describe('KeyedLock', () => {
  it('serializes tasks with the same key and releases after errors', async () => {
    const lock = new KeyedLock();
    const order: string[] = [];
    const slow = lock.run('k', async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      order.push('first');
      throw new Error('boom');
    });
    const fast = lock.run('k', async () => {
      order.push('second');
    });

    await expect(slow).rejects.toThrow('boom');
    await fast;
    expect(order).toEqual(['first', 'second']);
  });
});

describe('InMemoryEventBus', () => {
  const event = (eventName: string) => ({
    eventId: 'evt-1',
    eventName,
    occurredOn: new Date(0),
    payload: {},
  });

  it('delivers events to every subscriber of that event name', async () => {
    const bus = new InMemoryEventBus();
    const received: string[] = [];
    bus.subscribe('BookingConfirmed', async () => {
      received.push('a');
    });
    bus.subscribe('BookingConfirmed', async () => {
      received.push('b');
    });
    bus.subscribe('BookingCancelled', async () => {
      received.push('c');
    });

    await bus.publish(event('BookingConfirmed'));

    expect(received.sort()).toEqual(['a', 'b']);
    expect(bus.publishedEvents()).toHaveLength(1);
  });

  it('isolates the publisher from failing subscribers', async () => {
    const errors: unknown[] = [];
    const bus = new InMemoryEventBus((error) => errors.push(error));
    bus.subscribe('BookingConfirmed', async () => {
      throw new Error('mail server down');
    });

    await expect(bus.publish(event('BookingConfirmed'))).resolves.toBe(
      undefined,
    );
    expect(errors).toHaveLength(1);
  });
});
