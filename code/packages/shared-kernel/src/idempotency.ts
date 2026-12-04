import { KeyedLock } from './keyed-lock.js';

/** Stores the outcome of a command under the client's idempotency key. */
export interface IdempotencyStore<T> {
  get(key: string): Promise<T | undefined>;
  put(key: string, outcome: T): Promise<void>;
}

export class InMemoryIdempotencyStore<T> implements IdempotencyStore<T> {
  private readonly outcomes = new Map<string, T>();

  async get(key: string): Promise<T | undefined> {
    return this.outcomes.get(key);
  }

  async put(key: string, outcome: T): Promise<void> {
    this.outcomes.set(key, outcome);
  }
}

/**
 * Runs a command at most once per idempotency key: a retry with the same
 * key receives the stored outcome. Outcomes rejected by `shouldStore` (for
 * example a temporary failure of a dependency) are not stored, so the client
 * can retry them.
 */
export class IdempotentExecutor<T> {
  private readonly lock = new KeyedLock();

  constructor(
    private readonly store: IdempotencyStore<T>,
    private readonly shouldStore: (outcome: T) => boolean = () => true,
  ) {}

  async execute(key: string, command: () => Promise<T>): Promise<T> {
    return this.lock.run(key, async () => {
      const previous = await this.store.get(key);
      if (previous !== undefined) return previous;

      const outcome = await command();
      if (this.shouldStore(outcome)) {
        await this.store.put(key, outcome);
      }
      return outcome;
    });
  }
}
