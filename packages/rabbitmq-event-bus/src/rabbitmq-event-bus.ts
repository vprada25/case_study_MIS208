import type {
  DomainEvent,
  EventBus,
  EventHandler,
} from '@hotel-booking/shared-kernel';
import amqp, {
  type Channel,
  type ChannelModel,
  type ConfirmChannel,
  type ConsumeMessage,
  type RecoveringChannelModel,
} from 'amqplib';

export const DEFAULT_EXCHANGE = 'hotel-booking.events';

type LogFn = (details: Record<string, unknown>, message: string) => void;

export interface BusLogger {
  readonly info: LogFn;
  readonly warn: LogFn;
  readonly error: LogFn;
}

export interface RabbitMqEventBusOptions {
  readonly url: string;
  /** Name of the publishing service, sent as the AMQP app-id. */
  readonly appId: string;
  /** Topic exchange shared by all services. */
  readonly exchange?: string;
  /** Durable queue of this consumer; needed only to subscribe. */
  readonly queue?: string;
  /** Messages delivered to this consumer before it acknowledges them. */
  readonly prefetch?: number;
  /** Events kept while the broker is unreachable; the oldest are dropped. */
  readonly maxPendingEvents?: number;
  readonly logger?: BusLogger;
}

/** Wire format of an event: JSON with the date as ISO 8601. */
interface EventMessage {
  readonly eventId: string;
  readonly eventName: string;
  readonly occurredOn: string;
  readonly payload: unknown;
}

/** One JSON line per entry, like the services' own logs. */
function consoleLogger(appId: string): BusLogger {
  const write =
    (level: string): LogFn =>
    (details, message) => {
      const fields = Object.fromEntries(
        Object.entries(details).map(([key, value]) => [
          key,
          value instanceof Error ? value.message : value,
        ]),
      );
      const entry = {
        level,
        time: Date.now(),
        component: 'event-bus',
        appId,
        ...fields,
        msg: message,
      };
      process.stdout.write(`${JSON.stringify(entry)}\n`);
    };
  return { info: write('info'), warn: write('warn'), error: write('error') };
}

/**
 * EventBus adapter for RabbitMQ.
 *
 * - Publish: topic exchange, routing key = event name, persistent messages
 *   and publisher confirms (an event counts as published once the broker has
 *   stored it). While the broker is unreachable, events wait in memory and
 *   are sent after reconnecting, so a broker outage never fails a booking.
 * - Subscribe: one durable queue per consumer service, bound to the events it
 *   handles, manual acknowledgements and a dead-letter queue for messages
 *   whose handler fails. Delivery is at least once: handlers must be
 *   idempotent.
 * - Recovery: amqplib reconnects with exponential backoff and `setup`
 *   declares the topology again after every connection.
 */
export class RabbitMqEventBus implements EventBus {
  private readonly exchange: string;
  private readonly deadLetterExchange: string;
  private readonly logger: BusLogger;
  private readonly handlers = new Map<string, EventHandler[]>();
  private readonly pending: DomainEvent[] = [];
  private connection: RecoveringChannelModel | undefined;
  private publisher: ConfirmChannel | undefined;
  private consumer: Channel | undefined;

  private constructor(private readonly options: RabbitMqEventBusOptions) {
    this.exchange = options.exchange ?? DEFAULT_EXCHANGE;
    this.deadLetterExchange = `${this.exchange}.dead-letter`;
    this.logger = options.logger ?? consoleLogger(options.appId);
  }

  /** Returns at once; the connection is established in the background. */
  static async connect(
    options: RabbitMqEventBusOptions,
  ): Promise<RabbitMqEventBus> {
    const bus = new RabbitMqEventBus(options);
    const connection = await amqp.connect(options.url, {
      recovery: {
        initialDelay: 200,
        maxDelay: 5_000,
        waitForConnect: false,
        setup: (model: ChannelModel) => bus.setup(model),
      },
    });
    connection.on('connect', () =>
      bus.logger.info({ exchange: bus.exchange }, 'event bus connected'),
    );
    connection.on('disconnect', (error: Error) => {
      bus.publisher = undefined;
      bus.consumer = undefined;
      bus.logger.warn({ reason: error.message }, 'event bus disconnected');
    });
    connection.on('error', (error: Error) =>
      bus.logger.warn({ reason: error.message }, 'event bus error'),
    );
    bus.connection = connection;
    return bus;
  }

  /** Resolves once the first connection and its topology are ready. */
  async waitUntilReady(): Promise<void> {
    await this.connection?.waitForConnect();
    while (!this.publisher) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }

  async publish(event: DomainEvent): Promise<void> {
    const publisher = this.publisher;
    if (!publisher) {
      this.keepForLater(event, 'broker not connected');
      return;
    }
    try {
      await this.publishConfirmed(publisher, event);
    } catch (error) {
      this.keepForLater(event, (error as Error).message);
    }
  }

  subscribe<TEvent extends DomainEvent>(
    eventName: string,
    handler: EventHandler<TEvent>,
  ): void {
    if (!this.options.queue) {
      throw new Error('A queue is required to subscribe to events.');
    }
    const handlers = this.handlers.get(eventName) ?? [];
    handlers.push(handler as EventHandler);
    this.handlers.set(eventName, handlers);
    this.consumer
      ?.bindQueue(this.options.queue, this.exchange, eventName)
      .catch((error: unknown) =>
        this.logger.error({ eventName, error }, 'queue binding failed'),
      );
  }

  async close(): Promise<void> {
    await this.connection?.close();
  }

  /** Runs after every (re)connection: topology, consumer, pending events. */
  private async setup(model: ChannelModel): Promise<void> {
    const publisher = await model.createConfirmChannel();
    await publisher.assertExchange(this.exchange, 'topic', { durable: true });

    if (this.options.queue) {
      this.consumer = await this.startConsumer(model, this.options.queue);
    }
    this.publisher = publisher;
    await this.flushPending();
  }

  private async startConsumer(
    model: ChannelModel,
    queue: string,
  ): Promise<Channel> {
    const channel = await model.createChannel();
    const deadLetterQueue = `${queue}.dead-letter`;
    await channel.assertExchange(this.deadLetterExchange, 'direct', {
      durable: true,
    });
    await channel.assertQueue(deadLetterQueue, { durable: true });
    await channel.bindQueue(deadLetterQueue, this.deadLetterExchange, queue);
    await channel.assertQueue(queue, {
      durable: true,
      deadLetterExchange: this.deadLetterExchange,
      deadLetterRoutingKey: queue,
    });
    for (const eventName of this.handlers.keys()) {
      await channel.bindQueue(queue, this.exchange, eventName);
    }
    await channel.prefetch(this.options.prefetch ?? 10);
    await channel.consume(queue, (message) => {
      if (message) void this.deliver(channel, message);
    });
    return channel;
  }

  private async deliver(
    channel: Channel,
    message: ConsumeMessage,
  ): Promise<void> {
    let event: DomainEvent;
    try {
      event = this.decode(message);
    } catch (error) {
      this.logger.error({ error }, 'malformed event sent to dead letters');
      channel.nack(message, false, false);
      return;
    }
    try {
      for (const handler of this.handlers.get(event.eventName) ?? []) {
        await handler(event);
      }
      channel.ack(message);
    } catch (error) {
      this.logger.error(
        { eventId: event.eventId, eventName: event.eventName, error },
        'event handler failed; message sent to dead letters',
      );
      channel.nack(message, false, false);
    }
  }

  private publishConfirmed(
    channel: ConfirmChannel,
    event: DomainEvent,
  ): Promise<void> {
    const message: EventMessage = {
      eventId: event.eventId,
      eventName: event.eventName,
      occurredOn: event.occurredOn.toISOString(),
      payload: event.payload,
    };
    return new Promise((resolve, reject) => {
      channel.publish(
        this.exchange,
        event.eventName,
        Buffer.from(JSON.stringify(message)),
        {
          persistent: true,
          contentType: 'application/json',
          messageId: event.eventId,
          type: event.eventName,
          appId: this.options.appId,
          timestamp: Math.floor(event.occurredOn.getTime() / 1000),
        },
        (error: unknown) => (error ? reject(toError(error)) : resolve()),
      );
    });
  }

  private decode(message: ConsumeMessage): DomainEvent {
    const body = JSON.parse(message.content.toString('utf8')) as EventMessage;
    if (typeof body.eventId !== 'string' || !body.eventName) {
      throw new Error('event without eventId or eventName');
    }
    return {
      eventId: body.eventId,
      eventName: body.eventName,
      occurredOn: new Date(body.occurredOn),
      payload: body.payload,
    };
  }

  private keepForLater(event: DomainEvent, reason: string): void {
    const limit = this.options.maxPendingEvents ?? 10_000;
    if (this.pending.length >= limit) {
      const dropped = this.pending.shift();
      this.logger.error(
        { eventId: dropped?.eventId },
        'pending events limit reached; oldest event dropped',
      );
    }
    this.pending.push(event);
    this.logger.warn(
      { eventId: event.eventId, eventName: event.eventName, reason },
      'event kept until the broker is available',
    );
  }

  private async flushPending(): Promise<void> {
    const events = this.pending.splice(0);
    for (const event of events) {
      await this.publish(event);
    }
    if (events.length > 0) {
      this.logger.info({ count: events.length }, 'pending events published');
    }
  }
}

const toError = (value: unknown): Error =>
  value instanceof Error ? value : new Error(String(value));
