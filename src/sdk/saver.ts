import type { RuntimeClient } from "./client";

export type SaveState = "idle" | "saving" | "saved" | "error";

interface Pending {
  action: string;
  payload: unknown;
}

const RETRY_MS = 3000;

/**
 * Runs actions that save what the user does. Each change has a key; a newer
 * change with the same key replaces one that is still waiting (e.g. typing).
 * Failed saves are retried. Without a token nothing is saved.
 */
export class ActionSaver {
  private pending = new Map<string, Pending>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private running = 0;

  constructor(
    private readonly client: Pick<RuntimeClient, "token" | "action">,
    private readonly onState: (state: SaveState) => void,
    private readonly retryMs = RETRY_MS,
  ) {}

  /** Saves after `delayMs`; a newer change with the same key replaces this one until then. */
  save(key: string, action: string, payload: unknown, delayMs = 0): void {
    if (!this.client.token) return;
    this.pending.set(key, { action, payload });
    const timer = this.timers.get(key);
    if (timer) clearTimeout(timer);
    this.timers.set(
      key,
      setTimeout(() => void this.flush(key), delayMs),
    );
    if (delayMs > 0) this.onState("saving");
  }

  /** Sends everything still waiting at once, e.g. when the page goes away. */
  sendAll(): void {
    for (const [key, change] of this.pending) {
      clearTimeout(this.timers.get(key));
      void this.client.action(change.action, change.payload, true).catch(() => {});
    }
    this.pending.clear();
    this.timers.clear();
  }

  private async flush(key: string): Promise<void> {
    this.timers.delete(key);
    const change = this.pending.get(key);
    if (!change) return;
    this.pending.delete(key);
    this.running++;
    this.onState("saving");
    try {
      await this.client.action(change.action, change.payload);
      this.running--;
      if (this.running === 0 && this.pending.size === 0) this.onState("saved");
    } catch {
      this.running--;
      this.onState("error");
      // Retry unless a newer change for the same key is already waiting.
      if (!this.pending.has(key)) {
        this.pending.set(key, change);
        this.timers.set(
          key,
          setTimeout(() => void this.flush(key), this.retryMs),
        );
      }
    }
  }
}
