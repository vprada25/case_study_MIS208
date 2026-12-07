/**
 * Runs tasks that share a key one after another (tasks with different keys
 * still run concurrently). Examples: two hold requests for the same hotel
 * never pick the same room; two retries with the same idempotency key never
 * run the same command twice.
 *
 * It protects a single process; with several instances the same guarantee
 * must come from the database (a unique constraint or a transaction).
 */
export class KeyedLock {
  private readonly tails = new Map<string, Promise<void>>();

  async run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    let release: () => void = () => undefined;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => current);
    this.tails.set(key, tail);

    await previous;
    try {
      return await task();
    } finally {
      release();
      if (this.tails.get(key) === tail) {
        this.tails.delete(key);
      }
    }
  }
}
