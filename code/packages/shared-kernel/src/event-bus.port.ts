import type { DomainEvent } from './domain-event.js';

export type EventHandler<TEvent extends DomainEvent = DomainEvent> = (
  event: TEvent,
) => Promise<void>;

/** Port for publish/subscribe messaging. Adapters: in-memory (dev/tests) or a message broker. */
export interface EventBus {
  publish(event: DomainEvent): Promise<void>;
  subscribe<TEvent extends DomainEvent>(
    eventName: string,
    handler: EventHandler<TEvent>,
  ): void;
}
