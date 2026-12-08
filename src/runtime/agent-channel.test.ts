import { describe, expect, it } from "vitest";
import { AgentChannel, type AgentStatus } from "./agent-channel";

describe("AgentChannel", () => {
  it("hands a waiting agent the next question at once", async () => {
    const channel = new AgentChannel();
    const waiting = channel.next(5000);

    channel.push({ kind: "question", id: "q-1", needsAnswer: true });

    await expect(waiting).resolves.toEqual({ kind: "question", id: "q-1", needsAnswer: true });
  });

  it("keeps questions until an agent asks, oldest first, each once", async () => {
    const channel = new AgentChannel();
    channel.push({ kind: "question", id: "q-1", needsAnswer: true });
    channel.push({ kind: "question", id: "q-2", needsAnswer: true });
    channel.push({ kind: "question", id: "q-1", needsAnswer: true });

    expect(await channel.next(10)).toEqual({ kind: "question", id: "q-1", needsAnswer: true });
    expect(await channel.next(10)).toEqual({ kind: "question", id: "q-2", needsAnswer: true });
    expect(await channel.next(10)).toEqual({ kind: "idle" });
  });

  it("hands out an unanswered question again to a fresh wait", async () => {
    const channel = new AgentChannel();
    channel.push({ kind: "question", id: "q-1", needsAnswer: true });
    await channel.next(10);

    expect(await channel.next(10)).toEqual({ kind: "idle" });
    expect(await channel.next(10, { fresh: true })).toEqual({
      kind: "question",
      id: "q-1",
      needsAnswer: true,
    });

    channel.settle("q-1");
    expect(await channel.next(10, { fresh: true })).toEqual({ kind: "idle" });
  });

  it("lets a newer wait replace an older one", async () => {
    const channel = new AgentChannel();
    const older = channel.next(5000);
    const newer = channel.next(5000);

    await expect(older).resolves.toEqual({ kind: "replaced" });
    channel.push({ kind: "question", id: "q-1", needsAnswer: true });
    await expect(newer).resolves.toEqual({ kind: "question", id: "q-1", needsAnswer: true });
  });

  it("hands out an event without an answer only once", async () => {
    const channel = new AgentChannel();
    channel.push({ kind: "review" });

    expect(await channel.next(10)).toEqual({ kind: "review" });
    expect(await channel.next(10, { fresh: true })).toEqual({ kind: "idle" });
  });

  it("reports whether and who is listening", async () => {
    const statuses: AgentStatus[] = [];
    const channel = new AgentChannel((status) => statuses.push(status));
    expect(channel.status).toEqual({ listening: false, name: undefined });

    const waiting = channel.next(20, { name: "Claude Code" });
    expect(channel.status).toEqual({ listening: true, name: "Claude Code" });
    await waiting;
    expect(channel.status.listening).toBe(false);

    channel.push({ kind: "question", id: "q-1", needsAnswer: true });
    await channel.next(10);
    expect(channel.status.listening).toBe(true);
    channel.settle("q-1");
    expect(channel.status.listening).toBe(false);
    expect(statuses.length).toBeGreaterThan(0);
  });
});
