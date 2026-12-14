import { describe, expect, it } from "vitest";
import {
  createLight,
  defaultLightSettings,
  lightBounds,
  lightNear,
  shadowChange,
  type LightSettings,
} from "./light";

const lightFrom = (changes: Partial<LightSettings>, to = { x: 200, y: 100 }) =>
  createLight({ ...defaultLightSettings(), ...changes }, { x: 100, y: 100 }, to);

describe("lightNear", () => {
  it("picks a circle or cone at its source, not out in its light", () => {
    for (const shape of ["circle", "cone"] as const) {
      const light = lightFrom({ shape });
      expect(lightNear(light, { x: 105, y: 95 }, 10)).toBe(true);
      expect(lightNear(light, { x: 150, y: 100 }, 10)).toBe(false);
    }
  });

  it("picks a line or gradient anywhere along it", () => {
    for (const shape of ["line", "gradient"] as const) {
      const light = lightFrom({ shape, width: 50 });
      expect(lightNear(light, { x: 150, y: 108 }, 10)).toBe(true);
      expect(lightNear(light, { x: 150, y: 130 }, 10)).toBe(false);
    }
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
