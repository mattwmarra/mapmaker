import { describe, expect, it } from "vitest";
import { createStamp } from "$lib/stamps/stamp";
import {
  createLightingLayer,
  createMap,
  createPaintLayer,
  createPathLayer,
  createStampLayer,
  usedAssets,
  type StampLayer,
} from "./document";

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
