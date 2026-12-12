import { describe, expect, it } from "vitest";
import { createLayer, createMap, parseMap, usedAssets } from "./document";

describe("parseMap", () => {
  it("reads back a serialized map", () => {
    const map = createMap("Crypt", 20, 15, 128);

    expect(parseMap(JSON.stringify(map))).toEqual(map);
  });

  it("gives maps saved before grid settings existed the default grid", () => {
    const { grid, ...older } = createMap("Crypt", 20, 15);

    expect(parseMap(JSON.stringify(older)).grid).toEqual(grid);
  });

  it("rejects maps from an unknown format version", () => {
    expect(() => parseMap('{"version": 7}')).toThrow("Unsupported map version: 7");
  });
});

describe("usedAssets", () => {
  it("lists each asset placed anywhere on the map once", () => {
    const map = createMap("Crypt", 10, 10);
    map.layers.push(createLayer("Props"));
    const place = (asset: string) => ({ id: asset, asset, x: 0, y: 0, rotation: 0, scale: 1, flipX: false, tint: "#ffffff", opacity: 1 });
    map.layers[0].stamps = [place("rug.png"), place("tree.png")];
    map.layers[1].stamps = [place("tree.png")];

    expect(usedAssets(map)).toEqual(["rug.png", "tree.png"]);
  });
});
