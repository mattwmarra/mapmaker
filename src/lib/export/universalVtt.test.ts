import { describe, expect, it } from "vitest";
import { createLightingLayer, createMap, type Light } from "$lib/map/document";
import { universalVtt } from "./universalVtt";

function light(fields: Partial<Light>): Light {
  const defaults = { shape: "circle", shadow: false, color: "#ffd9a0", intensity: 0.8, softness: 0.5, width: 0, spread: 45 } as const;
  return { id: "l", ...defaults, global: false, x1: 200, y1: 100, x2: 500, y2: 100, ...fields };
}

function dungeon() {
  const map = createMap("Crypt", 4, 3, 100);
  const lighting = createLightingLayer("Lighting");
  lighting.lights = [light({}), light({ shape: "cone" }), light({ shadow: true }), light({ global: true, x1: 0 })];
  map.layers.push(lighting);
  map.walls = [{ id: "w", points: [{ x: 0, y: 0 }, { x: 400, y: 0 }], blocksLight: true }];
  map.doors = [{ id: "d", x1: 100, y1: 0, x2: 200, y2: 0, open: true, blocksLight: true }];
  return map;
}

describe("universalVtt", () => {
  it("gives the map size in squares at the exported grid size", () => {
    expect(universalVtt(dungeon(), 70).resolution).toEqual({
      map_origin: { x: 0, y: 0 },
      map_size: { x: 4, y: 3 },
      pixels_per_grid: 70,
    });
  });

  it("cuts doors out of the walls and lists them as portals", () => {
    const vtt = universalVtt(dungeon(), 70);
    expect(vtt.line_of_sight).toEqual([
      [{ x: 0, y: 0 }, { x: 1, y: 0 }],
      [{ x: 2, y: 0 }, { x: 4, y: 0 }],
    ]);
    expect(vtt.portals).toEqual([
      {
        position: { x: 1.5, y: 0 },
        bounds: [{ x: 1, y: 0 }, { x: 2, y: 0 }],
        rotation: 0,
        closed: false,
        freestanding: false,
      },
    ]);
  });

  it("exports round lights only, with local ones casting shadows", () => {
    expect(universalVtt(dungeon(), 70).lights).toEqual([
      { position: { x: 2, y: 1 }, range: 3, intensity: 0.8, color: "ffffd9a0", shadows: true },
      { position: { x: 0, y: 1 }, range: 5, intensity: 0.8, color: "ffffd9a0", shadows: false },
    ]);
  });

  it("leaves out lights on a hidden lighting layer", () => {
    const map = dungeon();
    map.layers[1].visible = false;
    const vtt = universalVtt(map, 70);
    expect([vtt.lights, vtt.environment.baked_lighting]).toEqual([[], false]);
  });
});
