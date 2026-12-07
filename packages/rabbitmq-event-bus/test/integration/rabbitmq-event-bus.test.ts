import { randomUUID } from 'node:crypto';
import type { DomainEvent } from '@hotel-booking/shared-kernel';
import amqp from 'amqplib';
import { afterAll, describe, expect, it } from 'vitest';
import { RabbitMqEventBus } from '../../src/rabbitmq-event-bus.js';

/** Runs only against a real broker: RABBITMQ_URL=amqp://localhost:5672 */
const url = process.env['RABBITMQ_URL'] ?? '';

async function waitFor(
  condition: () => boolean | Promise<boolean>,
  timeoutMs = 5_000,
): Promise<void> {
  const start = Date.now();
  while (!(await condition())) {
    if (Date.now() - start > timeoutMs) throw new Error('timed out');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

const anEvent = (eventName: string): DomainEvent<{ bookingId: string }> => ({
  eventId: randomUUID(),
  eventName,
  occurredOn: new Date('2027-01-10T15:00:00.000Z'),
  payload: { bookingId: 'BKG-20270115-0001' },
});

describe.skipIf(!url)('RabbitMqEventBus (real broker)', () => {
  const exchange = `test.${randomUUID()}`;
  const queues: string[] = [];
  const buses: RabbitMqEventBus[] = [];

  async function connect(queue?: string): Promise<RabbitMqEventBus> {
    if (queue) queues.push(queue, `${queue}.dead-letter`);
    const bus = await RabbitMqEventBus.connect({
      url,
      appId: 'test',
      exchange,
      ...(queue ? { queue } : {}),
    });
    buses.push(bus);
    return bus;
  }

  afterAll(async () => {
    await Promise.all(buses.map((bus) => bus.close()));
    const connection = await amqp.connect(url);
    const channel = await connection.createChannel();
    for (const queue of queues) await channel.deleteQueue(queue);
    await channel.deleteExchange(exchange);
    await channel.deleteExchange(`${exchange}.dead-letter`);
    await connection.close();
  });

  it('delivers a published event to the subscribed service', async () => {
    const received: DomainEvent[] = [];
    const consumer = await connect(`test.${randomUUID()}`);
    consumer.subscribe('BookingConfirmed', async (event) => {
      received.push(event);
    });
    await consumer.waitUntilReady();
    const publisher = await connect();
    const event = anEvent('BookingConfirmed');

    // Published before the connection is ready: kept and sent afterwards
    await publisher.publish(event);
    await waitFor(() => received.length === 1);

    expect(received[0]).toEqual(event);
    expect(received[0]?.occurredOn).toBeInstanceOf(Date);
  });

  it('moves a message whose handler fails to the dead-letter queue', async () => {
    const queue = `test.${randomUUID()}`;
    const consumer = await connect(queue);
    consumer.subscribe('BookingCancelled', async () => {
      throw new Error('SMTP server down');
    });
    await consumer.waitUntilReady();
    const publisher = await connect();
    await publisher.waitUntilReady();

    await publisher.publish(anEvent('BookingCancelled'));

    const connection = await amqp.connect(url);
    const channel = await connection.createChannel();
    await waitFor(async () => {
      const deadLetters = await channel.checkQueue(`${queue}.dead-letter`);
      return deadLetters.messageCount === 1;
    });
    await connection.close();
  });
});
