import type { DomainEvent } from './domain-event.js';
import type { EventBus, EventHandler } from './event-bus.port.js';

/**
 * Publish/subscribe inside one process, for development and tests. Every
 * subscriber receives its own copy; a failing handler does not affect the
 * publisher or the other subscribers.
 */
export class InMemoryEventBus implements EventBus {
  private readonly handlers = new Map<string, EventHandler[]>();
  private readonly published: DomainEvent[] = [];

  constructor(
    private readonly onHandlerError: (error: unknown) => void = () => {},
  ) {}

  async publish(event: DomainEvent): Promise<void> {
    this.published.push(event);
    const handlers = this.handlers.get(event.eventName) ?? [];
    await Promise.all(
      handlers.map((handler) =>
        handler(event).catch((error: unknown) => this.onHandlerError(error)),
      ),
    );
  }

  subscribe<TEvent extends DomainEvent>(
    eventName: string,
    handler: EventHandler<TEvent>,
  ): void {
    const handlers = this.handlers.get(eventName) ?? [];
    handlers.push(handler as EventHandler);
    this.handlers.set(eventName, handlers);
  }

  /** Events published so far, in order (useful to assert in tests). */
  publishedEvents(): readonly DomainEvent[] {
    return [...this.published];
  }
}
