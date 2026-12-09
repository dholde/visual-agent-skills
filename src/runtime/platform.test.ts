import { describe, expect, it } from "vitest";
import { checkPlatform, currentPlatform, isAtLeast } from "./platform";

describe("platform", () => {
  it("detects Node under Vitest", () => {
    expect(currentPlatform()).toMatchObject({ name: "Node", version: process.versions.node });
  });

  it("compares versions by major and minor", () => {
    expect(isAtLeast("22.0.0", [22, 0])).toBe(true);
    expect(isAtLeast("21.9.9", [22, 0])).toBe(false);
    expect(isAtLeast("1.2.0", [1, 2])).toBe(true);
    expect(isAtLeast("1.1.45", [1, 2])).toBe(false);
    expect(isAtLeast("2.10.0", [1, 2])).toBe(true);
  });

  it("names the runtime and the version it needs", () => {
    expect(() => checkPlatform("vr", { name: "Bun", version: "1.1.3", minimum: [1, 2] })).toThrow(
      "vr needs Bun 1.2 or newer; this is Bun 1.1.3. Install a newer Bun and run it again.",
    );
    expect(() =>
      checkPlatform("vr", { name: "Node", version: "20.11.1", minimum: [22, 0] }),
    ).toThrow("vr needs Node 22 or newer; this is Node 20.11.1.");
    expect(() => checkPlatform("vr")).not.toThrow();
  });
});
