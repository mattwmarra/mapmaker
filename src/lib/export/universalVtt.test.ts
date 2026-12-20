import { describe, expect, it } from "vitest";
import {
  createLightingLayer,
  createMap,
  createStructureLayer,
  type Light,
  type MapDocument,
  type StructureLayer,
} from "$lib/map/document";
import { rectangleShape } from "$lib/shapes/shapes";
import { createRoom, createStructure } from "$lib/structures/structures";
import { defaultExportSettings, type ExportSettings } from "./exportMap";
import { exportNotes } from "./exportNotes";
import { universalVtt } from "./universalVtt";

function light(fields: Partial<Light>): Light {
  const defaults = { shape: "circle", shadow: false, color: "#ffd9a0", intensity: 0.8, softness: 0.5, width: 0, spread: 45 } as const;
  return { id: "l", ...defaults, global: false, flicker: 0, pulse: 0, on: true, x1: 200, y1: 100, x2: 500, y2: 100, points: [], stamp: null, ...fields };
}

function settings(fields: Partial<ExportSettings> = {}): ExportSettings {
  return { ...defaultExportSettings(), format: "uvtt", pixelsPerSquare: 70, ...fields };
}

function dungeon(lights = [light({}), light({ shadow: true }), light({ global: true, x1: 0 })]) {
  const map = createMap("Crypt", 4, 3, 100);
  const lighting = { ...createLightingLayer("Lighting"), blendMode: "multiply" as const, ambient: "#202830", lights };
  map.layers.push(lighting);
  map.walls = [{ id: "w", points: [{ x: 0, y: 0 }, { x: 400, y: 0 }], blocksLight: true }];
  map.doors = [{ id: "d", x1: 100, y1: 0, x2: 200, y2: 0, open: true, blocksLight: true, secret: false, locked: false }];
  return map;
}

function keep(door: "art" | null) {
  const map = createMap("Keep", 4, 3, 100);
  const art = door && { asset: "door.png", scale: 1 };
  const structure = createStructure(createRoom(rectangleShape({ x: 0, y: 0 }, { x: 200, y: 100 }), null), null, art, null);
  structure.doors = [{ id: "gate", x1: 50, y1: 0, x2: 150, y2: 0, open: false, secret: false, locked: false }];
  map.layers.push({ ...createStructureLayer("Buildings"), structures: [structure] });
  return map;
}

const vttOf = (map: MapDocument, fields: Partial<ExportSettings> = {}) => universalVtt(map, settings(fields), []);

describe("universalVtt", () => {
  it("gives the map size in squares at the exported grid size", () => {
    expect(vttOf(dungeon()).resolution).toEqual({
      map_origin: { x: 0, y: 0 },
      map_size: { x: 4, y: 3 },
      pixels_per_grid: 70,
    });
  });

  it("cuts doors out of the walls and lists them as closed portals, open or not", () => {
    const vtt = vttOf(dungeon());
    expect(vtt.line_of_sight).toEqual([
      [{ x: 0, y: 0 }, { x: 1, y: 0 }],
      [{ x: 2, y: 0 }, { x: 4, y: 0 }],
    ]);
    expect(vtt.portals).toEqual([
      {
        position: { x: 1.5, y: 0 },
        bounds: [{ x: 1, y: 0 }, { x: 2, y: 0 }],
        rotation: 0,
        closed: true,
        freestanding: false,
      },
    ]);
  });

  it("exports a secret door as a wall rather than a portal", () => {
    const map = dungeon();
    map.doors[0].secret = true;
    const vtt = vttOf(map);

    expect(vtt.line_of_sight).toContainEqual([{ x: 1, y: 0 }, { x: 2, y: 0 }]);
    expect(vtt.portals).toEqual([]);
  });

  it("exports a secret structure door as a wall", () => {
    const map = keep("art");
    (map.layers[1] as StructureLayer).structures[0].doors[0].secret = true;
    const vtt = vttOf(map);

    expect(vtt.line_of_sight).toContainEqual([{ x: 0.5, y: 0 }, { x: 1.5, y: 0 }]);
    expect(vtt.portals).toEqual([]);
  });

  it("keeps walls that let light through as sight lines", () => {
    const map = dungeon();
    map.walls[0].blocksLight = false;
    expect(vttOf(map).line_of_sight).toHaveLength(2);
  });

  it("adds structure walls to the sight lines and their doors to the portals", () => {
    const vtt = vttOf(keep("art"));

    expect(vtt.line_of_sight).toHaveLength(5);
    expect(vtt.portals).toHaveLength(1);
    expect(vtt.portals[0].closed).toBe(true);
  });

  it("makes a structure door with no art a portal too, since it is drawn as a door", () => {
    const vtt = vttOf(keep(null));
    expect(vtt.portals).toHaveLength(1);
    expect(vtt.portals[0].closed).toBe(true);
  });

  it("lists structure windows as open portals, out of the sight lines", () => {
    const map = createMap("Keep", 4, 3, 100);
    const structure = createStructure(createRoom(rectangleShape({ x: 0, y: 0 }, { x: 200, y: 100 }), null), null, null, null);
    structure.windows = [{ id: "pane", x1: 50, y1: 0, x2: 150, y2: 0 }];
    map.layers.push({ ...createStructureLayer("Buildings"), structures: [structure] });

    const vtt = vttOf(map);

    expect(vtt.line_of_sight).toHaveLength(5);
    expect(vtt.portals).toEqual([
      { position: { x: 1, y: 0 }, bounds: [{ x: 0.5, y: 0 }, { x: 1.5, y: 0 }], rotation: 0, closed: false, freestanding: false },
    ]);
  });

  it("closes each light-blocking outline into a sight line around the object", () => {
    const crate = [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
      { x: 200, y: 200 },
    ];
    expect(universalVtt(dungeon(), settings(), [crate, []]).objects_line_of_sight).toEqual([
      [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 1 }],
    ]);
  });

  it("exports lights, with local ones casting shadows and darkening shadows left out", () => {
    expect(vttOf(dungeon()).lights).toEqual([
      { position: { x: 2, y: 1 }, range: 3, intensity: 0.8, color: "ffffd9a0", shadows: true },
      { position: { x: 0, y: 1 }, range: 5, intensity: 0.8, color: "ffffd9a0", shadows: false },
    ]);
  });

  it("shines a cone all around its origin and lays a line out as a row of lights", () => {
    const map = dungeon([light({ shape: "cone" }), light({ shape: "line", width: 100 }), light({ shape: "gradient" })]);

    const lights = vttOf(map).lights;

    expect(lights[0]).toMatchObject({ position: { x: 2, y: 1 }, range: 3 });
    expect(lights.slice(1).map((l) => [l.position.x, l.range])).toEqual([
      [2, 1],
      [3, 1],
      [4, 1],
      [5, 1],
    ]);
  });

  it("leaves lights out of the file when asked, and darkness out of the image", () => {
    const vtt = vttOf(dungeon(), { bakeLighting: false, includeLights: false });
    expect([vtt.lights, vtt.environment]).toEqual([[], { baked_lighting: false, ambient_light: "ffffffff" }]);
  });

  it("starts from the lighting layer's darkness when its lights are in the file but not the image", () => {
    expect(vttOf(dungeon(), { bakeLighting: false }).environment).toEqual({ baked_lighting: false, ambient_light: "ff202830" });
  });

  it("reads mid grey on an overlay lighting layer as the map fully lit", () => {
    const map = dungeon();
    const lighting = map.layers.find((l) => l.kind === "lighting")!;
    Object.assign(lighting, { blendMode: "overlay", ambient: "#808080" });

    expect(vttOf(map, { bakeLighting: false }).environment.ambient_light).toBe("ffffffff");
  });

  it("leaves out lights on a hidden lighting layer", () => {
    const map = dungeon();
    map.layers[1].visible = false;
    const vtt = vttOf(map);
    expect([vtt.lights, vtt.environment.baked_lighting]).toEqual([[], false]);
  });
});

describe("exportNotes", () => {
  it("lists the lights UniversalVTT can only come close to or has to leave out", () => {
    const map = dungeon([
      light({ shape: "cone" }),
      light({ shape: "cone" }),
      light({ shape: "line", width: 100 }),
      light({ shape: "gradient" }),
      light({ shadow: true }),
    ]);

    expect(exportNotes(map, settings())).toEqual([
      "2 cone lights exported as point lights",
      "1 line light exported as rows of point lights",
      "1 gradient light left out",
      "1 shadow left out",
    ]);
  });

  it("says nothing about lights left out of the file on purpose", () => {
    expect(exportNotes(dungeon([light({ shape: "cone" })]), settings({ includeLights: false }))).toEqual([]);
  });

  it("warns that walls letting light through will block it in the file", () => {
    const map = dungeon([]);
    map.doors[0].blocksLight = false;
    expect(exportNotes(map, settings())).toEqual(["Walls and doors that let light through will block it too (1)"]);
  });

  it("says where a Foundry scene goes and that gradients are left out of it", () => {
    expect(exportNotes(dungeon([light({ shape: "gradient" })]), settings({ format: "foundry" }))).toEqual([
      "Unzip into Foundry's Data folder, then import the scene.json inside into a new scene",
      "1 gradient light left out",
    ]);
  });

  it("warns that an image leaves out the walls", () => {
    expect(exportNotes(dungeon(), settings({ format: "png" }))).toEqual([
      "Walls and doors are left out of an image. UniversalVTT keeps them.",
    ]);
  });
});
