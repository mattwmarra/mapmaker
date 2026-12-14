import { describe, expect, it } from "vitest";
import type { Light } from "$lib/map/document";
import { lightBrightness } from "./animation";
import { createLight, defaultLightSettings } from "./light";

const torch = (changes: Partial<Light> = {}) => ({
  ...createLight(defaultLightSettings(), { x: 0, y: 0 }, { x: 100, y: 0 }),
  flicker: 1,
  pulse: 1,
  ...changes,
});

// Every frame of a loop, plus the one after the last, which should land back on the first.
function frames(light: Light, loop: number, fps: number) {
  return Array.from({ length: loop * fps + 1 }, (_, i) => lightBrightness(light, { time: i / fps, loop }));
}

describe("lightBrightness", () => {
  it("ends each loop where it began, at every loop length", () => {
    const light = torch();
    for (const loop of [2, 3, 4, 7, 10]) {
      const brightness = frames(light, loop, 24);
      expect(brightness.at(-1)).toBeCloseTo(brightness[0], 9);
    }
  });

  it("holds a light without flicker or pulse steady", () => {
    expect(new Set(frames(torch({ flicker: 0, pulse: 0 }), 4, 15))).toEqual(new Set([1]));
  });

  it("keeps a full-strength flicker within half the light's intensity either way, and moves it", () => {
    const brightness = frames(torch({ pulse: 0 }), 6, 30);
    expect(Math.min(...brightness)).toBeGreaterThanOrEqual(0.5);
    expect(Math.max(...brightness)).toBeLessThanOrEqual(1.5);
    expect(Math.max(...brightness) - Math.min(...brightness)).toBeGreaterThan(0.2);
  });

  it("never dims a light at full flicker and pulse into a shadow", () => {
    expect(Math.min(...frames(torch(), 10, 30))).toBeGreaterThan(0);
  });

  it("gives the same light the same flicker every time, and different lights different ones", () => {
    const light = torch();
    expect(frames({ ...light }, 4, 24)).toEqual(frames(light, 4, 24));
    expect(frames(torch(), 4, 24)).not.toEqual(frames(light, 4, 24));
  });
});
