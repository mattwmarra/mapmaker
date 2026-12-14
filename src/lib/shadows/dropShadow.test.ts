import { describe, expect, it } from "vitest";
import { defaultDropShadow } from "$lib/map/document";
import { shadowOffset } from "./dropShadow";

const shadow = (angle: number, distance: number) => ({ ...defaultDropShadow(256), angle, distance });

describe("shadowOffset", () => {
  it("drops the default shadow down and to the right, away from light at the top left", () => {
    const offset = shadowOffset(shadow(45, 20));

    expect(offset.x).toBeCloseTo(20 / Math.SQRT2);
    expect(offset.y).toBeCloseTo(20 / Math.SQRT2);
  });

  it("turns clockwise down the screen as the angle grows", () => {
    expect(shadowOffset(shadow(0, 10)).x).toBeCloseTo(10);
    expect(shadowOffset(shadow(90, 10)).y).toBeCloseTo(10);
    expect(shadowOffset(shadow(180, 10)).x).toBeCloseTo(-10);
    expect(shadowOffset(shadow(270, 10)).y).toBeCloseTo(-10);
  });

  it("leaves the shadow right under the stamp at no distance", () => {
    const offset = shadowOffset(shadow(135, 0));

    expect(Math.hypot(offset.x, offset.y)).toBe(0);
  });
});
