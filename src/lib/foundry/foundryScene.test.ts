import { describe, expect, it } from "vitest";
import type { Point } from "$lib/canvas/viewport";
import { defaultExportSettings, type ExportSettings } from "$lib/export/exportMap";
import {
  createLabelLayer,
  createLightingLayer,
  createMap,
  createStructureLayer,
  createWaterLayer,
  type Door,
  type Label,
  type Light,
  type MapDocument,
} from "$lib/map/document";
import { rectangleShape } from "$lib/shapes/shapes";
import { createRoom, createStructure } from "$lib/structures/structures";
import { foundryScene, sceneFolder } from "./foundryScene";

function settings(fields: Partial<ExportSettings> = {}): ExportSettings {
  return { ...defaultExportSettings(), format: "foundry", pixelsPerSquare: 70, ...fields };
}

const sceneOf = (map: MapDocument, fields: Partial<ExportSettings> = {}, solids: Point[][] = [], slowing: Point[][] = []) =>
  foundryScene(map, settings(fields), "mapmaker/crypt", solids, slowing);

function door(fields: Partial<Door> = {}): Door {
  return { id: "d", x1: 100, y1: 0, x2: 200, y2: 0, open: false, blocksLight: true, secret: false, locked: false, ...fields };
}

function crypt(doors: Door[] = []) {
  const map = createMap("Crypt", 4, 3, 100);
  map.walls = [{ id: "w", points: [{ x: 0, y: 0 }, { x: 400, y: 0 }], blocksLight: true }];
  map.doors = doors;
  return map;
}

function lit(lights: Partial<Light>[]) {
  const map = crypt();
  const defaults = { shape: "circle", shadow: false, color: "#ffd9a0", intensity: 1, softness: 0.5, width: 0, spread: 90 } as const;
  const base = { ...defaults, global: false, flicker: 0, pulse: 0, on: true, x1: 100, y1: 100, x2: 300, y2: 100, points: [], stamp: null };
  map.layers.push({ ...createLightingLayer("Lighting"), lights: lights.map((l, i) => ({ id: `l${i}`, ...base, ...l })) });
  return map;
}

function labeled(gmOnly: boolean) {
  const map = crypt();
  const label: Label = {
    id: "a",
    text: "Altar",
    x: 200,
    y: 100,
    size: 40,
    rotation: 0,
    font: "serif",
    color: "#ffffff",
    outline: { color: "#000000", width: 0 },
    align: "center",
  };
  map.layers.push({ ...createLabelLayer("Notes"), gmOnly, labels: [label] });
  return map;
}

describe("foundryScene", () => {
  it("sizes the scene to the image, with no padding and a square the exported size", () => {
    const scene = sceneOf(crypt());
    expect(scene).toMatchObject({
      name: "Crypt",
      width: 280,
      height: 210,
      padding: 0,
      background: { src: "mapmaker/crypt/map.webp" },
      grid: { type: 1, size: 70, distance: 5, units: "ft" },
    });
  });

  it("cuts doors out of the walls and keeps each door's state", () => {
    const doors = [door({ open: true }), door({ locked: true }), door({ secret: true })];

    const scene = sceneOf(crypt(doors));

    expect(scene.walls.filter((w) => w.door === 0).map((w) => w.c)).toEqual([
      [0, 0, 70, 0],
      [140, 0, 280, 0],
    ]);
    expect(scene.walls.filter((w) => w.door !== 0).map(({ door, ds }) => [door, ds])).toEqual([
      [1, 1],
      [1, 2],
      [2, 0],
    ]);
  });

  it("lets light through walls and doors that do not block it, but never sight or movement", () => {
    const map = crypt([door({ blocksLight: false })]);
    map.walls[0].blocksLight = false;

    expect(sceneOf(map).walls.map(({ move, sight, light }) => [move, sight, light])).toEqual([
      [20, 20, 0],
      [20, 20, 0],
      [20, 20, 0],
    ]);
  });

  it("makes a structure door a door once it has art, and leaves a bare doorway open", () => {
    const keep = (art: boolean) => {
      const map = createMap("Keep", 4, 3, 100);
      const structure = createStructure(createRoom(rectangleShape({ x: 0, y: 0 }, { x: 200, y: 100 }), null), null, null, null);
      structure.door = art ? { asset: "door.png", scale: 1 } : null;
      structure.doors = [{ id: "gate", x1: 50, y1: 0, x2: 150, y2: 0, open: false, secret: false, locked: false }];
      map.layers.push({ ...createStructureLayer("Buildings"), structures: [structure] });
      return map;
    };

    expect(sceneOf(keep(true)).walls.filter((w) => w.door === 1)).toHaveLength(1);
    expect(sceneOf(keep(false)).walls.filter((w) => w.door !== 0)).toEqual([]);
  });

  it("lets sight and light through windows from close by, but not movement", () => {
    const map = createMap("Keep", 4, 3, 100);
    const structure = createStructure(createRoom(rectangleShape({ x: 0, y: 0 }, { x: 200, y: 100 }), null), null, null, null);
    structure.windows = [{ id: "pane", x1: 50, y1: 0, x2: 150, y2: 0 }];
    map.layers.push({ ...createStructureLayer("Buildings"), structures: [structure] });

    expect(sceneOf(map).walls.find((w) => "threshold" in w)).toMatchObject({
      c: [35, 0, 105, 0],
      move: 20,
      sight: 30,
      light: 30,
      threshold: { sight: 10, light: 10 },
    });
  });

  it("rings a light-blocking outline with walls a token can still cross", () => {
    const crate = [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
      { x: 200, y: 200 },
    ];

    const rings = sceneOf(crypt(), {}, [crate, []]).walls.slice(1);

    expect(rings.map((w) => w.c)).toEqual([
      [70, 70, 140, 70],
      [140, 70, 140, 140],
      [140, 140, 70, 70],
    ]);
    expect(rings.every((w) => w.move === 0 && w.sight === 20 && w.light === 20)).toBe(true);
  });

  it("reaches as far in feet as the light reaches in squares, bright for the part that does not fade", () => {
    expect(sceneOf(lit([{}])).lights).toEqual([
      {
        x: 70,
        y: 70,
        rotation: 0,
        walls: true,
        config: { dim: 10, bright: 5, color: "#ffd9a0", alpha: 0.5, angle: 360, negative: false, animation: { type: null } },
      },
    ]);
  });

  it("points a cone the way it faces, measured from facing down", () => {
    const [light] = sceneOf(lit([{ shape: "cone" }])).lights;
    expect([light.rotation, light.config.angle]).toEqual([270, 90]);
  });

  it("frees global lights from walls, turns shadows negative, and leaves gradients out", () => {
    const lights = sceneOf(lit([{ global: true }, { shadow: true }, { shape: "gradient" }])).lights;
    expect(lights.map((l) => [l.walls, l.config.negative])).toEqual([
      [false, false],
      [true, true],
    ]);
  });

  it("plays the stronger of flicker and pulse", () => {
    const lights = sceneOf(lit([{ flicker: 0.6, pulse: 0.2 }, { flicker: 0.1, pulse: 0.8 }])).lights;
    expect(lights.map((l) => l.config.animation)).toEqual([
      { type: "torch", speed: 5, intensity: 6 },
      { type: "pulse", speed: 2, intensity: 8 },
    ]);
  });

  it("leaves lights out when asked, and lights turned off always", () => {
    expect(sceneOf(lit([{}]), { includeLights: false }).lights).toEqual([]);
    expect(sceneOf(lit([{ on: false }])).lights).toEqual([]);
  });

  it("pins each label as a note at its place", () => {
    expect(sceneOf(labeled(false)).notes).toEqual([{ x: 140, y: 70, text: "Altar", fontSize: 28, textColor: "#ffffff" }]);
  });

  it("leaves GM-only labels out unless asked for, like the image does", () => {
    expect(sceneOf(labeled(true)).notes).toEqual([]);
    expect(sceneOf(labeled(true), { audience: "gm" }).notes).toHaveLength(1);
  });

  it("gathers slowing stamps and difficult water into one region that doubles the cost of moving", () => {
    const map = crypt();
    const look = { deep: "#1d4a52", shallow: "#3f8f8f", shore: 50, foam: false, ripples: false, pattern: null };
    const pond: [number, number][][][] = [[[[0, 0], [100, 0], [100, 100]]]];
    const lava = { ...look, id: "lava", shape: pond, terrain: "hazard" as const };
    map.layers.push({ ...createWaterLayer("Water"), bodies: [{ ...look, id: "pond", shape: pond, terrain: "difficult" }, lava] });
    const rubble = [{ x: 200, y: 200 }, { x: 300, y: 200 }, { x: 300, y: 300 }];

    const [region] = sceneOf(map, {}, [], [rubble]).regions;

    expect(region.shapes).toEqual([
      { type: "polygon", points: [140, 140, 210, 140, 210, 210], hole: false },
      { type: "polygon", points: [0, 0, 70, 0, 70, 70], hole: false },
    ]);
    expect(region.behaviors).toEqual([
      { name: "Difficult terrain", type: "modifyMovementCost", system: { difficulties: { walk: 2, crawl: 2, climb: 2 } } },
    ]);
  });

  it("has no regions on a map with no difficult terrain", () => {
    expect(sceneOf(crypt()).regions).toEqual([]);
  });
});

describe("sceneFolder", () => {
  it("names the folder after the zip, in letters and dashes a path can hold", () => {
    expect(sceneFolder("C:\\Maps\\The Old Crypt - gm - 140px.zip")).toBe("mapmaker/the-old-crypt-gm-140px");
  });
});
