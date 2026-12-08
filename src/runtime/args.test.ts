import { describe, expect, it } from "vitest";
import { numberFlag, parseArgs, stringFlag } from "./args";

describe("parseArgs", () => {
  it("splits the command, positional arguments and flags", () => {
    expect(parseArgs(["answer", "q-1", "answer.md", "--timeout", "30", "--no-open"])).toEqual({
      command: "answer",
      positional: ["q-1", "answer.md"],
      flags: { timeout: "30", "no-open": true },
    });
  });

  it("reads --name=value and keeps switches from eating the next argument", () => {
    expect(parseArgs(["serve", "--foreground", "--base=main", "extra"])).toEqual({
      command: "serve",
      positional: ["extra"],
      flags: { foreground: true, base: "main" },
    });
  });

  it("checks flag values", () => {
    const args = parseArgs(["wait", "--timeout", "abc", "--agent"]);

    expect(() => numberFlag(args, "timeout")).toThrow("--timeout must be a positive whole number.");
    expect(() => stringFlag(args, "agent")).toThrow("--agent needs a value.");
    expect(numberFlag(parseArgs(["--port", "8080"]), "port")).toBe(8080);
  });
});
