import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActionSaver, type SaveState } from "./saver";

/** A fake client that records actions and fails while `failing` is set. */
function fakeClient(token = "t") {
  const sent: { action: string; payload: unknown; keepalive?: boolean }[] = [];
  const client = {
    token,
    failing: false,
    action: vi.fn(async (action: string, payload?: unknown, keepalive?: boolean) => {
      if (client.failing) throw new Error("offline");
      sent.push({ action, payload, keepalive });
      return {};
    }),
  };
  return { client, sent };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("ActionSaver", () => {
  it("sends only the newest change of a key once typing pauses", async () => {
    const { client, sent } = fakeClient();
    const states: SaveState[] = [];
    const saver = new ActionSaver(client, (state) => states.push(state));

    saver.save("box:a", "set-box", { comment: "H" }, 400);
    saver.save("box:a", "set-box", { comment: "Hi" }, 400);
    saver.save("position", "set-position", { stepId: "b" });
    await vi.runAllTimersAsync();

    expect(sent).toEqual([
      { action: "set-position", payload: { stepId: "b" }, keepalive: undefined },
      { action: "set-box", payload: { comment: "Hi" }, keepalive: undefined },
    ]);
    expect(states.at(-1)).toBe("saved");
  });

  it("retries a failed save", async () => {
    const { client, sent } = fakeClient();
    const states: SaveState[] = [];
    const saver = new ActionSaver(client, (state) => states.push(state), 1000);
    client.failing = true;

    saver.save("box:a", "set-box", { checked: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(states.at(-1)).toBe("error");

    client.failing = false;
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent).toEqual([{ action: "set-box", payload: { checked: true }, keepalive: undefined }]);
    expect(states.at(-1)).toBe("saved");
  });

  it("sends what is waiting at once when the page goes away", async () => {
    const { client, sent } = fakeClient();
    const saver = new ActionSaver(client, () => {});

    saver.save("box:a", "set-box", { comment: "Almost" }, 400);
    saver.sendAll();
    await vi.runAllTimersAsync();

    expect(sent).toEqual([{ action: "set-box", payload: { comment: "Almost" }, keepalive: true }]);
  });

  it("saves nothing without a token", async () => {
    const { client, sent } = fakeClient("");
    const saver = new ActionSaver(client, () => {});

    saver.save("box:a", "set-box", {});
    await vi.runAllTimersAsync();

    expect(sent).toEqual([]);
  });
});
