// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * A tiny typed event emitter used by the MapLibre adapter. Handlers that throw
 * never stop other handlers from running.
 */
export class Emitter<Events extends object> {
  /** Each event's handlers, replaced and never changed in place, so an emit needs no copy. */
  private readonly handlers = new Map<
    keyof Events,
    readonly ((payload: never) => void)[]
  >();

  /** Subscribes to an event. Returns the unsubscribe function. */
  on<K extends keyof Events>(
    event: K,
    handler: (payload: Events[K]) => void,
  ): () => void {
    const stored = handler as (payload: never) => void;
    const before = this.handlers.get(event) ?? [];
    if (!before.includes(stored)) {
      this.handlers.set(event, [...before, stored]);
    }
    return () => {
      const now = this.handlers.get(event);
      if (now) {
        this.handlers.set(
          event,
          now.filter((item) => item !== stored),
        );
      }
    };
  }

  /** Calls every handler subscribed to `event`. */
  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    for (const handler of this.handlers.get(event) ?? []) {
      try {
        (handler as (value: Events[K]) => void)(payload);
      } catch (error) {
        console.error(error);
      }
    }
  }

  /** Removes every handler. */
  clear(): void {
    this.handlers.clear();
  }
}
