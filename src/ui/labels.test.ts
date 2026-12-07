import { describe, expect, it } from "vitest";
import { assignLabelTones } from "./labels";

const label = (id: string) => ({ id, name: id });

describe("assignLabelTones", () => {
  it("gives different labels different tones", () => {
    const tones = assignLabelTones([label("config"), label("connection")]);

    expect(tones.get("config")?.tone).not.toEqual(tones.get("connection")?.tone);
  });

  it("cycles through the palette when there are more labels than tones", () => {
    const labels = Array.from({ length: 6 }, (_, index) => label(`label-${index}`));
    const tones = assignLabelTones(labels);

    expect(tones.get("label-5")?.tone).toEqual(tones.get("label-0")?.tone);
  });
});
