import { describe, expect, it } from "vitest";
import { createLightingLayer, createMap, createStampLayer, parseMap, usedAssets, type StampLayer } from "./document";

describe("parseMap", () => {
  it("reads back a serialized map", () => {
    const map = createMap("Crypt", 20, 15, 128);

    expect(parseMap(JSON.stringify(map))).toEqual(map);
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

  it("rejects maps from an unknown format version", () => {
    expect(() => parseMap('{"version": 7}')).toThrow("Unsupported map version: 7");
  });
});

describe("usedAssets", () => {
  it("lists each asset placed anywhere on the map once", () => {
    const map = createMap("Crypt", 10, 10);
    const props = createStampLayer("Props");
    map.layers.push(props, createLightingLayer("Lighting"));
    const place = (asset: string) => ({ id: asset, asset, x: 0, y: 0, rotation: 0, scale: 1, flipX: false, tint: "#ffffff", opacity: 1 });
    (map.layers[0] as StampLayer).stamps = [place("rug.png"), place("tree.png")];
    props.stamps = [place("tree.png")];

    expect(usedAssets(map)).toEqual(["rug.png", "tree.png"]);
  });
});
