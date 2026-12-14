import { describe, expect, it } from "vitest";
import {
  createLight,
  defaultLightSettings,
  lightBounds,
  lightCovers,
  shadowChange,
  type LightSettings,
} from "./light";

const lightFrom = (changes: Partial<LightSettings>, to = { x: 200, y: 100 }) =>
  createLight({ ...defaultLightSettings(), ...changes }, { x: 100, y: 100 }, to);

describe("lightCovers", () => {
  it("picks a circle anywhere within its reach", () => {
    const light = lightFrom({ shape: "circle" });
    expect(lightCovers(light, { x: 60, y: 140 }, 10)).toBe(true);
    expect(lightCovers(light, { x: 220, y: 100 }, 10)).toBe(false);
  });

  it("picks a cone only inside its spread", () => {
    const light = lightFrom({ shape: "cone", spread: 45 });
    expect(lightCovers(light, { x: 180, y: 110 }, 10)).toBe(true);
    expect(lightCovers(light, { x: 60, y: 100 }, 10)).toBe(false);
  });

  it("picks a light at its source even when it reaches no further", () => {
    const light = lightFrom({ shape: "circle" }, { x: 100, y: 100 });
    expect(lightCovers(light, { x: 105, y: 95 }, 10)).toBe(true);
  });

  it("picks a line across its width", () => {
    const light = lightFrom({ shape: "line", width: 50 });
    expect(lightCovers(light, { x: 150, y: 140 }, 10)).toBe(true);
    expect(lightCovers(light, { x: 150, y: 160 }, 10)).toBe(false);
  });

  it("picks a gradient only along its line, since it lights everything", () => {
    const light = lightFrom({ shape: "gradient", width: 50 });
    expect(lightCovers(light, { x: 150, y: 108 }, 10)).toBe(true);
    expect(lightCovers(light, { x: 150, y: 130 }, 10)).toBe(false);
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
