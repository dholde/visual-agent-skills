import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { FileError } from "./files";
import { StateStore } from "./state-store";
import { tempDir } from "./testing";

const NotesSchema = z.object({
  version: z.literal(1),
  owner: z.string(),
  notes: z.record(z.string(), z.string()),
});

type Notes = z.infer<typeof NotesSchema>;

const open = (file: string, owner = "a") =>
  StateStore.open<Notes>(
    file,
    NotesSchema,
    () => ({ version: 1, owner, notes: {} }),
    (saved) => ({ ...saved, owner }),
  );

describe("StateStore", () => {
  it("starts empty and saves every change to the file", async () => {
    const file = join(tempDir(), "feature", "x", "state.json");
    const store = await open(file);

    expect(store.current).toEqual({ version: 1, owner: "a", notes: {} });

    await store.update((s) => ({ ...s, notes: { ...s.notes, one: "first" } }));

    expect(JSON.parse(readFileSync(file, "utf8")).notes).toEqual({ one: "first" });
  });

  it("applies changes one after the other", async () => {
    const file = join(tempDir(), "state.json");
    const store = await open(file);

    await Promise.all(
      ["one", "two", "three", "four"].map((key) =>
        store.update((s) => ({ ...s, notes: { ...s.notes, [key]: key } })),
      ),
    );

    const saved = JSON.parse(readFileSync(file, "utf8"));
    expect(Object.keys(saved.notes)).toEqual(["one", "two", "three", "four"]);
  });

  it("adapts a saved state when it is opened again", async () => {
    const file = join(tempDir(), "state.json");
    const first = await open(file, "old");
    await first.update((s) => ({ ...s, notes: { one: "kept" } }));

    const reopened = await open(file, "new");

    expect(reopened.current.owner).toBe("new");
    expect(reopened.current.notes).toEqual({ one: "kept" });
  });

  it("refuses an invalid change without saving it", async () => {
    const file = join(tempDir(), "state.json");
    const store = await open(file);

    await expect(store.update((s) => ({ ...s, version: 2 as 1 }))).rejects.toThrow();
    await store.update((s) => ({ ...s, notes: { two: "second" } }));

    expect(store.current.version).toBe(1);
    expect(store.current.notes).toEqual({ two: "second" });
  });

  it("reports a broken state file clearly", async () => {
    const file = join(tempDir(), "state.json");
    writeFileSync(file, "{ broken");

    await expect(open(file)).rejects.toThrow(FileError);
    await expect(open(file)).rejects.toThrow(/is not valid JSON/);
  });
});
