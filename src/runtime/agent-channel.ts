import type { AgentEvent } from "./skill";

/**
 * The line from the page to the agent (docs/decisions.md #4): `wait`
 * long-polls for the next event. Only one agent listens at a time; a newer
 * `wait` takes over from an older one. Events that need an answer stay until
 * they are answered; the others are handed out once.
 */

export type PollResult = AgentEvent | { kind: "idle" } | { kind: "replaced" };

export interface AgentStatus {
  /** An agent is waiting for events, or working on one it got. */
  listening: boolean;
  /** The name it gave with --agent, if any. */
  name?: string;
}

interface Waiter {
  resolve: (result: PollResult) => void;
  timer: ReturnType<typeof setTimeout>;
}

/** How long an agent counts as present after it got an event, while it works on it. */
const WORKING_MS = 15 * 60 * 1000;

export class AgentChannel {
  private waiter: Waiter | undefined;
  private queue: AgentEvent[] = [];
  /** Events handed out since the last fresh `wait`; not handed out again until then. */
  private delivered = new Set<string>();
  private name: string | undefined;
  private lastDelivery = 0;

  constructor(private readonly onStatus: (status: AgentStatus) => void = () => {}) {}

  get status(): AgentStatus {
    const working = Date.now() - this.lastDelivery < WORKING_MS && this.lastDelivery > 0;
    return { listening: this.waiter !== undefined || working, name: this.name };
  }

  /** Adds an event. A waiting agent gets it at once. */
  push(event: AgentEvent): void {
    const key = keyOf(event);
    if (!this.queue.some((queued) => keyOf(queued) === key)) this.queue.push(event);
    this.deliver();
  }

  /** Drops the event with this id: it was answered. */
  settle(id: string): void {
    const settled = this.queue.filter((queued) => queued.needsAnswer && queued.id === id);
    this.queue = this.queue.filter((queued) => !settled.includes(queued));
    for (const event of settled) this.delivered.delete(keyOf(event));
    // Nothing handed out is left open: the agent is no longer working on anything.
    if (this.delivered.size === 0) this.lastDelivery = 0;
    this.onStatus(this.status);
  }

  /**
   * Waits up to `timeoutMs` for the next event. A fresh poll (a new `wait`
   * rather than the wait after `answer`) hands out again what was handed
   * out before but never settled, in case the agent that got it stopped.
   */
  next(timeoutMs: number, options: { fresh?: boolean; name?: string } = {}): Promise<PollResult> {
    if (options.name) this.name = options.name;
    if (options.fresh) this.delivered.clear();
    if (this.waiter) {
      clearTimeout(this.waiter.timer);
      this.waiter.resolve({ kind: "replaced" });
      this.waiter = undefined;
    }
    const ready = this.take();
    if (ready) {
      this.onStatus(this.status);
      return Promise.resolve(ready);
    }

    return new Promise((resolve) => {
      const waiter: Waiter = {
        resolve,
        timer: setTimeout(() => {
          if (this.waiter === waiter) this.waiter = undefined;
          resolve({ kind: "idle" });
          this.onStatus(this.status);
        }, timeoutMs),
      };
      this.waiter = waiter;
      this.onStatus(this.status);
    });
  }

  /** Ends a waiting poll, e.g. when the server stops. */
  close(): void {
    if (!this.waiter) return;
    clearTimeout(this.waiter.timer);
    this.waiter.resolve({ kind: "idle" });
    this.waiter = undefined;
  }

  private take(): AgentEvent | undefined {
    const event = this.queue.find((queued) => !this.delivered.has(keyOf(queued)));
    if (!event) return undefined;
    this.delivered.add(keyOf(event));
    if (!event.needsAnswer) this.queue = this.queue.filter((queued) => queued !== event);
    this.lastDelivery = Date.now();
    return event;
  }

  private deliver(): void {
    if (!this.waiter) return;
    const event = this.take();
    if (!event) return;
    const { resolve, timer } = this.waiter;
    clearTimeout(timer);
    this.waiter = undefined;
    resolve(event);
    this.onStatus(this.status);
  }
}

function keyOf(event: AgentEvent): string {
  return `${event.kind}:${event.id ?? ""}`;
}
