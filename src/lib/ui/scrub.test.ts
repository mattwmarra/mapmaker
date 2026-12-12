import { describe, expect, it } from "vitest";
import { scrubbed, snap } from "./scrub";

const percent = { min: 0, max: 1, step: 0.01 };
const pixels = { min: 1, max: 2048, step: 1 };

describe("scrubbed", () => {
  it("moves one step for every two pixels dragged", () => {
    expect(scrubbed(200, 20, pixels)).toBe(210);
    expect(scrubbed(200, -20, pixels)).toBe(190);
  });

  it("stops at the ends of the range", () => {
    expect(scrubbed(0.5, 1000, percent)).toBe(1);
    expect(scrubbed(5, -1000, pixels)).toBe(1);
  });
});

describe("snap", () => {
  it("rounds to the step without float noise", () => {
    expect(snap(0.1 + 0.2, percent)).toBe(0.3);
    expect(snap(199.6, pixels)).toBe(200);
  });
});
