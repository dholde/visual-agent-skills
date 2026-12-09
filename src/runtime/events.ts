import type { ServerResponse } from "node:http";
// From node:timers, not the globals: under Deno the globals return numbers without unref().
import { setInterval } from "node:timers";

/**
 * Server-sent events to the open pages: the session after every change and
 * whether an agent is listening (docs/decisions.md, tech stack).
 */
export class EventHub {
  private clients = new Set<ServerResponse>();
  private keepAlive: ReturnType<typeof setInterval>;

  constructor() {
    // A comment line now and then keeps proxies and browsers from closing the stream.
    this.keepAlive = setInterval(() => {
      for (const client of this.clients) client.write(": keep-alive\n\n");
    }, 25_000);
    this.keepAlive.unref();
  }

  /** Turns a response into an event stream and sends the first events. */
  open(res: ServerResponse, initial: readonly { event: string; data: unknown }[]): void {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
      "X-Content-Type-Options": "nosniff",
    });
    this.clients.add(res);
    res.on("close", () => this.clients.delete(res));
    for (const { event, data } of initial) send(res, event, data);
  }

  broadcast(event: string, data: unknown): void {
    for (const client of this.clients) send(client, event, data);
  }

  close(): void {
    clearInterval(this.keepAlive);
    for (const client of this.clients) client.end();
    this.clients.clear();
  }
}

function send(res: ServerResponse, event: string, data: unknown): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}
