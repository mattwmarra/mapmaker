import { describe, expect, it } from "vitest";
import { edgeAimedAt, edgeBetweenEnds, edgeHandle, edgeLight, edgeLine, sweptShare } from "./edge";
import { createLight, defaultLightSettings, lightBounds, lightCovers } from "./light";

// A cliff top bending from (0, 0) up to (100, -50) and back down to (200, 0), casting 100 pixels.
const cliff = () =>
  edgeLight({ ...defaultLightSettings(), shape: "edge", shadow: true, width: 100 }, [
    { x: 0, y: 0 },
    { x: 100, y: -50 },
    { x: 200, y: 0 },
  ]);

describe("edge lights", () => {
  it("casts to the right of the way the line was drawn", () => {
    expect(edgeHandle(cliff())).toEqual({ x: 100, y: 50 });
  });

  it("follows the drawn line's bends, fading out over its length", () => {
    const light = cliff();

    expect(sweptShare(light, { x: 100, y: -50 })).toBeCloseTo(0);
    expect(sweptShare(light, { x: 100, y: 0 })).toBeCloseTo(0.5);
    expect(sweptShare(light, { x: 50, y: 50 })).toBeCloseTo(0.75);
    expect(sweptShare(light, { x: 100, y: -60 })).toBeNull();
    expect(sweptShare(light, { x: 100, y: 60 })).toBeNull();
  });

  it("turns and stretches to put its knob where it is dragged", () => {
    const light = { ...cliff(), ...edgeAimedAt(cliff(), { x: 100, y: -250 }) };

    expect(light.width).toBe(200);
    expect(edgeHandle(light)).toEqual({ x: 100, y: -250 });
    expect(sweptShare(light, { x: 100, y: -150 })).toBeCloseTo(0.5);
  });

  it("is picked and bounded by the ground it casts over", () => {
    const light = cliff();

    expect(lightCovers(light, { x: 150, y: 40 }, 10)).toBe(true);
    expect(lightCovers(light, { x: 150, y: -80 }, 10)).toBe(false);
    expect(lightBounds(light, { x: 0, y: 0, width: 1000, height: 1000 })).toEqual({ x: 0, y: -50, width: 200, height: 150 });
  });

  it("keeps its line as offsets from its start, so moving the start carries the line", () => {
    const light = { ...cliff(), x1: 500, y1: 500 };

    expect(edgeLine(light)[1]).toEqual({ x: 600, y: 450 });
  });

  it("runs a light switched to an edge straight between its two points", () => {
    const light = createLight(defaultLightSettings(), { x: 100, y: 100 }, { x: 300, y: 100 });
    const edge = { ...light, shape: "edge" as const, ...edgeBetweenEnds(light) };

    expect(edgeLine(edge)).toEqual([
      { x: 100, y: 100 },
      { x: 300, y: 100 },
    ]);
    expect(sweptShare(edge, { x: 200, y: 100 + edge.width / 2 })).toBeCloseTo(0.5);
  });
});
