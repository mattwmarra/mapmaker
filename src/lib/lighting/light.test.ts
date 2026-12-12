import { describe, expect, it } from "vitest";
import {
  createLight,
  defaultLightSettings,
  distanceToSegment,
  lightBounds,
  lightContains,
  shadowChange,
  type LightSettings,
} from "./light";

const lightFrom = (changes: Partial<LightSettings>, to = { x: 200, y: 100 }) =>
  createLight({ ...defaultLightSettings(), ...changes }, { x: 100, y: 100 }, to);

describe("distanceToSegment", () => {
  it("measures to the nearest end beyond the segment and straight across within it", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 10, y: 0 };
    expect(distanceToSegment({ x: 5, y: 3 }, a, b)).toBe(3);
    expect(distanceToSegment({ x: 13, y: 4 }, a, b)).toBe(5);
  });
});

describe("lightContains", () => {
  it("picks a circle anywhere within its radius", () => {
    const circle = lightFrom({ shape: "circle" });
    expect(lightContains(circle, { x: 100, y: 190 })).toBe(true);
    expect(lightContains(circle, { x: 100, y: 210 })).toBe(false);
  });

  it("picks a line within its width of the segment", () => {
    const line = lightFrom({ shape: "line", width: 20 });
    expect(lightContains(line, { x: 150, y: 115 })).toBe(true);
    expect(lightContains(line, { x: 150, y: 125 })).toBe(false);
  });

  it("picks a cone only inside its spread, on either side of its direction", () => {
    const cone = lightFrom({ shape: "cone", spread: 90 });
    expect(lightContains(cone, { x: 160, y: 140 })).toBe(true);
    expect(lightContains(cone, { x: 160, y: 60 })).toBe(true);
    expect(lightContains(cone, { x: 120, y: 160 })).toBe(false);
    expect(lightContains(cone, { x: 50, y: 100 })).toBe(false);
  });

  it("picks a cone pointing left across the angle wrap", () => {
    const cone = lightFrom({ shape: "cone", spread: 45 }, { x: 0, y: 100 });
    expect(lightContains(cone, { x: 20, y: 95 })).toBe(true);
    expect(lightContains(cone, { x: 20, y: 105 })).toBe(true);
  });

  it("never picks a gradient by its area", () => {
    expect(lightContains(lightFrom({ shape: "gradient" }), { x: 100, y: 100 })).toBe(false);
  });
});

describe("shadowChange", () => {
  it("swaps the default light color for black and back", () => {
    const light = defaultLightSettings();
    const shadow = { ...light, ...shadowChange(light, true) };
    expect(shadow.color).toBe("#000000");
    expect({ ...shadow, ...shadowChange(shadow, false) }.color).toBe(light.color);
  });

  it("keeps a color the user picked", () => {
    expect(shadowChange({ ...defaultLightSettings(), color: "#3355ff" }, true)).toEqual({ shadow: true });
  });
});

describe("lightBounds", () => {
  const area = { x: -50, y: 0, width: 1000, height: 800 };

  it("covers the light map's whole area for a gradient", () => {
    expect(lightBounds(lightFrom({ shape: "gradient" }), area)).toEqual(area);
  });

  it("pads a line by its width on every side", () => {
    expect(lightBounds(lightFrom({ shape: "line", width: 10 }), area)).toEqual({ x: 90, y: 90, width: 120, height: 20 });
  });

  it("centers circles and cones on their start", () => {
    expect(lightBounds(lightFrom({ shape: "cone" }), area)).toEqual({ x: 0, y: 0, width: 200, height: 200 });
  });
});
