import type { z } from "zod";
import { readJsonFile, writeJsonAtomic } from "./files";

/**
 * A skill's saved state (e.g. the reviewer's session.json). The server is its
 * only writer: changes are applied one after the other and every change is
 * saved atomically before it is confirmed (docs/decisions.md #7).
 */
export class StateStore<S> {
  private state: S;
  private queue: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly file: string,
    private readonly schema: z.ZodType<S>,
    state: S,
  ) {
    this.state = state;
  }

  /** Opens the state file, or starts with `empty()`; `adapt` updates a saved state. */
  static async open<S>(
    file: string,
    schema: z.ZodType<S>,
    empty: () => S,
    adapt: (saved: S) => S = (saved) => saved,
  ): Promise<StateStore<S>> {
    const saved = await readJsonFile(file, schema);
    return new StateStore(file, schema, saved === undefined ? empty() : adapt(saved));
  }

  get current(): S {
    return this.state;
  }

  /** Applies a change and saves it. Changes run strictly one after the other. */
  update(change: (state: S) => S): Promise<S> {
    const next = this.queue.then(async () => {
      const updated = this.schema.parse(change(this.state));
      await writeJsonAtomic(this.file, updated);
      this.state = updated;
      return updated;
    });
    // A failed save must not block the changes after it.
    this.queue = next.catch(() => undefined);
    return next;
  }
}
