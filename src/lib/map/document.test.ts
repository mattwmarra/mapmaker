import { describe, expect, it } from "vitest";
import { createLight, defaultLightSettings } from "$lib/lighting/light";
import { rectangleShape } from "$lib/shapes/shapes";
import { createStamp } from "$lib/stamps/stamp";
import { createRoom, createStructure } from "$lib/structures/structures";
import {
  createLightingLayer,
  createMap,
  createPaintLayer,
  createPathLayer,
  createStampLayer,
  createStructureLayer,
  createWaterLayer,
  parseMap,
  usedAssets,
  type Light,
  type LightingLayer,
  type Room,
  type Stamp,
  type StampLayer,
  type StructureLayer,
  type WaterLayer,
} from "./document";

describe("parseMap", () => {
  it("reads back a serialized map", () => {
    const map = createMap("Crypt", 20, 15, 128);

    expect(parseMap(JSON.stringify(map))).toEqual(map);
  });

  it("lets light through stamps saved before they could block it", () => {
    const map = createMap("Crypt", 20, 15);
    const older: Partial<Stamp> = createStamp("tree.png", { x: 0, y: 0 }, 1);
    delete older.blocksLight;
    (map.layers[0] as StampLayer).stamps = [older as Stamp];

    expect((parseMap(JSON.stringify(map)).layers[0] as StampLayer).stamps[0].blocksLight).toBe(false);
  });

  it("opens stamp layers saved before drop shadows with theirs off, sized to the map's squares", () => {
    const map = createMap("Crypt", 20, 15, 160);
    const { dropShadow, ...older } = map.layers[0] as StampLayer;
    const parsed = parseMap(JSON.stringify({ ...map, layers: [older] })).layers[0] as StampLayer;

    expect(parsed.dropShadow).toEqual(dropShadow);
    expect(parsed.dropShadow).toEqual({ on: false, angle: 45, distance: 10, softness: 16, opacity: 0.5 });
  });

  it("lets stamps saved before drop shadows cast one", () => {
    const map = createMap("Crypt", 20, 15);
    const older: Partial<Stamp> = createStamp("tree.png", { x: 0, y: 0 }, 1);
    delete older.dropShadow;
    (map.layers[0] as StampLayer).stamps = [older as Stamp];

    expect((parseMap(JSON.stringify(map)).layers[0] as StampLayer).stamps[0].dropShadow).toBe(true);
  });

  it("gives maps saved before grid settings existed the default grid", () => {
    const { grid, ...older } = createMap("Crypt", 20, 15);

    expect(parseMap(JSON.stringify(older)).grid).toEqual(grid);
  });

  it("treats layers saved before lighting layers existed as stamp layers", () => {
    const map = createMap("Crypt", 20, 15);
    const { kind, ...older } = map.layers[0];

    expect(parseMap(JSON.stringify({ ...map, layers: [older] })).layers[0].kind).toBe(kind);
  });

  it("gives maps saved before walls existed empty walls and doors", () => {
    const { walls, doors, ...older } = createMap("Crypt", 20, 15);
    const parsed = parseMap(JSON.stringify(older));

    expect([parsed.walls, parsed.doors]).toEqual([walls, doors]);
  });

  it("keeps lights from before blocking global, and makes older walls and doors block light", () => {
    const map = createMap("Crypt", 20, 15);
    const light = { id: "l", shape: "circle", shadow: false, color: "#ffffff", intensity: 1, softness: 0.5 };
    const lighting = { ...createLightingLayer("Lighting"), lights: [{ ...light, x1: 0, y1: 0, x2: 100, y2: 0 }] };
    const older = {
      ...map,
      layers: [...map.layers, lighting],
      walls: [{ id: "w", points: [] }],
      doors: [{ id: "d", x1: 0, y1: 0, x2: 1, y2: 0, open: false }],
    };
    const parsed = parseMap(JSON.stringify(older));

    expect((parsed.layers[1] as LightingLayer).lights[0].global).toBe(true);
    expect([parsed.walls[0].blocksLight, parsed.doors[0].blocksLight]).toEqual([true, true]);
  });

  it("holds lights from before flicker and pulse steady, turns them on, and gives them no edge line", () => {
    const map = createMap("Crypt", 20, 15);
    const older: Partial<Light> = createLight(defaultLightSettings(), { x: 0, y: 0 }, { x: 100, y: 0 });
    delete older.flicker;
    delete older.pulse;
    delete older.on;
    delete older.points;
    map.layers.push({ ...createLightingLayer("Lighting"), lights: [older as Light] });

    const light = (parseMap(JSON.stringify(map)).layers[1] as LightingLayer).lights[0];

    expect([light.flicker, light.pulse, light.on, light.points]).toEqual([0, 0, true, []]);
  });

  it("makes doors from before secret and locked doors neither, in walls and in structures", () => {
    const map = createMap("Crypt", 20, 15);
    const door = { id: "d", x1: 0, y1: 0, x2: 100, y2: 0, open: false };
    const room = { id: "r", shape: [], floor: null };
    const structure = { id: "s", rooms: [room], wall: null, door: null, window: null, doors: [door], windows: [] };
    const older = {
      ...map,
      layers: [...map.layers, { ...createStructureLayer("Structures"), structures: [structure] }],
      doors: [{ ...door, blocksLight: true }],
    };
    const parsed = parseMap(JSON.stringify(older));
    const inStructure = (parsed.layers[1] as StructureLayer).structures[0].doors[0];

    expect([parsed.doors[0], inStructure]).toMatchObject([
      { secret: false, locked: false },
      { secret: false, locked: false },
    ]);
  });

  it("gives maps saved before traits none, and their paint and path layers open ground", () => {
    const { traits, ...older } = createMap("Crypt", 20, 15);
    const { terrain: paintTerrain, ...paint } = createPaintLayer("Mud");
    const { terrain: pathTerrain, ...paths } = createPathLayer("Roads");
    const parsed = parseMap(JSON.stringify({ ...older, layers: [paint, paths] }));

    expect(parsed.traits).toEqual(traits);
    expect(parsed.layers).toMatchObject([{ terrain: paintTerrain }, { terrain: pathTerrain }]);
  });

  it("makes water saved before traits difficult, and lava a hazard", () => {
    const map = createMap("Crypt", 20, 15);
    const look = { shape: [], shallow: "#4a1406", shore: 256, foam: false, ripples: true };
    const bodies = [{ ...look, id: "pond", deep: "#1d4a52" }, { ...look, id: "lava", deep: "#ff8a1f" }];
    const water = { ...createWaterLayer("Water"), bodies };
    const parsed = parseMap(JSON.stringify({ ...map, layers: [water] })).layers[0] as WaterLayer;

    expect(parsed.bodies.map((b) => b.terrain)).toEqual(["difficult", "hazard"]);
  });

  it("opens rooms from before entrances as ordinary rooms", () => {
    const map = createMap("Crypt", 20, 15);
    const older: Partial<Room> = createRoom(rectangleShape({ x: 0, y: 0 }, { x: 100, y: 100 }), null);
    delete older.entrance;
    map.layers.push({ ...createStructureLayer("Buildings"), structures: [createStructure(older as Room, null, null, null)] });

    const layer = parseMap(JSON.stringify(map)).layers[1] as StructureLayer;

    expect(layer.structures[0].rooms[0].entrance).toBe(false);
  });

  it("rejects maps from an unknown format version", () => {
    expect(() => parseMap('{"version": 7}')).toThrow("Unsupported map version: 7");
  });
});

describe("usedAssets", () => {
  it("lists each asset placed anywhere on the map once", () => {
    const map = createMap("Crypt", 10, 10);
    const props = createStampLayer("Props", 256);
    map.layers.push(props, createLightingLayer("Lighting"));
    const place = (asset: string) => ({ ...createStamp(asset, { x: 0, y: 0 }, 1), id: asset });
    (map.layers[0] as StampLayer).stamps = [place("rug.png"), place("tree.png")];
    props.stamps = [place("tree.png")];

    expect(usedAssets(map)).toEqual(["rug.png", "tree.png"]);
  });

  it("lists the patterns paint is laid with, but nothing for erasing", () => {
    const map = createMap("Crypt", 10, 10);
    const paint = createPaintLayer("Paint");
    map.layers.push(paint);
    const mark = (pattern: { asset: string; scale: number } | null) => ({ id: "m", pattern, shape: [], softness: 0, opacity: 1 });
    paint.marks = [mark({ asset: "moss.png", scale: 1 }), mark(null)];

    expect(usedAssets(map)).toEqual(["moss.png"]);
  });

  it("lists the art paths are laid with", () => {
    const map = createMap("Crypt", 10, 10);
    const roads = createPathLayer("Roads");
    map.layers.push(roads);
    const path = (asset: string) => ({ id: asset, asset, points: [], width: 64, smooth: true, closed: false, fadeEnds: false, blocksLight: false });
    roads.paths = [path("road.png"), path("river.png")];

    expect(usedAssets(map)).toEqual(["road.png", "river.png"]);
  });
});
