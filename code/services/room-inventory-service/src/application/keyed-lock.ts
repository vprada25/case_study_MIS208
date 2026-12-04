/**
 * Runs tasks that share a key one after another (tasks with different keys
 * still run concurrently). Used so two concurrent hold requests for the same
 * hotel can never pick the same free room.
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
