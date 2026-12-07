import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sampleReview } from "./sample";

/**
 * The server's browser tests serve e2e/fixtures/sample-review.json, the
 * assembled sample. Regenerate it with `UPDATE_FIXTURES=1 npm test`.
 */
const fixture = new URL("../../../e2e/fixtures/sample-review.json", import.meta.url);

describe("the e2e sample review", () => {
  it("matches the sample draft", () => {
    const expected = sampleReview();
    if (process.env.UPDATE_FIXTURES) {
      writeFileSync(fixture, `${JSON.stringify(expected, null, 2)}\n`);
    }

    expect(JSON.parse(readFileSync(fixture, "utf8"))).toEqual(expected);
  });
});
