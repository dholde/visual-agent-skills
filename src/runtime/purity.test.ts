import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The runtime and the SDK are shared by every skill: they must not know
 * anything about one (docs/decisions.md, "Runtime and SDK").
 */

const GENERIC = ["src/runtime", "src/sdk"];
const SKILL_CODE = /from\s+["'](?:\.\.\/)+(?:review|shared|ui)\//;

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

describe("the generic runtime and SDK", () => {
  it("import nothing from a skill", () => {
    const offending = GENERIC.flatMap(files)
      .filter((file) => /\.tsx?$/.test(file))
      .filter((file) => SKILL_CODE.test(readFileSync(file, "utf8")));

    expect(offending).toEqual([]);
  });

  it("import Node's globals that Deno 2.0 lacks (docs/decisions.md #42)", () => {
    const offending = files("src/runtime")
      .filter((file) => /(?<!test)\.ts$/.test(file) && !file.endsWith("testing.ts"))
      .filter((file) => {
        const code = readFileSync(file, "utf8");
        const buffer = /\bBuffer\./.test(code) && !code.includes('from "node:buffer"');
        const timers = /\bsetInterval\(/.test(code) && !code.includes('from "node:timers"');
        return buffer || timers;
      });

    expect(offending).toEqual([]);
  });
});
