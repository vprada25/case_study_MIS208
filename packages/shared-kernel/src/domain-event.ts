/** Fact that happened in the domain and that other services may react to. */
export interface DomainEvent<TPayload = unknown> {
  readonly eventId: string;
  readonly eventName: string;
  readonly occurredOn: Date;
  readonly payload: TPayload;
}
