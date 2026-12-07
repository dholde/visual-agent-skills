import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { withBoxReview } from "../shared/session";
import { FileError } from "./files";
import { SessionStore } from "./session-store";
import { tempDir } from "./testing";

const approved = { checked: true, comment: "" };

describe("SessionStore", () => {
  it("starts empty and saves every change to the file", async () => {
    const file = join(tempDir(), "feature", "x", "session.json");
    const store = await SessionStore.open(file, "sha256:a");

    expect(store.current).toEqual({
      schemaVersion: 1,
      reviewFingerprint: "sha256:a",
      steps: {},
      chat: [],
    });

    await store.update((s) => ({
      ...s,
      steps: withBoxReview(s.steps, "step-1", "what", approved),
    }));

    expect(JSON.parse(readFileSync(file, "utf8")).steps).toEqual({ "step-1": { what: approved } });
  });

  it("applies changes one after the other", async () => {
    const file = join(tempDir(), "session.json");
    const store = await SessionStore.open(file, "sha256:a");

    await Promise.all(
      ["what", "why", "risks", "tests"].map((box) =>
        store.update((s) => ({
          ...s,
          steps: withBoxReview(s.steps, "step-1", box as "what", approved),
        })),
      ),
    );

    const saved = JSON.parse(readFileSync(file, "utf8"));
    expect(Object.keys(saved.steps["step-1"])).toEqual(["what", "why", "risks", "tests"]);
  });

  it("keeps the notes of a session from an earlier review", async () => {
    const file = join(tempDir(), "session.json");
    const first = await SessionStore.open(file, "sha256:old");
    await first.update((s) => ({ ...s, steps: withBoxReview(s.steps, "step-1", "why", approved) }));

    const reopened = await SessionStore.open(file, "sha256:new");

    expect(reopened.current.reviewFingerprint).toBe("sha256:new");
    expect(reopened.current.steps["step-1"]?.why).toEqual(approved);
  });

  it("refuses an invalid change without saving it", async () => {
    const file = join(tempDir(), "session.json");
    const store = await SessionStore.open(file, "sha256:a");

    await expect(store.update((s) => ({ ...s, schemaVersion: 2 as 1 }))).rejects.toThrow();
    await store.update((s) => ({ ...s, position: { stepId: "step-2" } }));

    expect(store.current.schemaVersion).toBe(1);
    expect(store.current.position).toEqual({ stepId: "step-2" });
  });

  it("reports a broken session file clearly", async () => {
    const file = join(tempDir(), "session.json");
    writeFileSync(file, "{ broken");

    await expect(SessionStore.open(file, "sha256:a")).rejects.toThrow(FileError);
    await expect(SessionStore.open(file, "sha256:a")).rejects.toThrow(/is not valid JSON/);
  });
});
