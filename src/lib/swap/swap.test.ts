import { describe, expect, it, vi } from "vitest";
import { createMap, createStampLayer, type Stamp, type StampLayer } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { createStamp } from "$lib/stamps/stamp";
import { swapArt, swappedArt } from "./swap";

vi.mock("$lib/assets/library", () => ({ importAsset: async (path: string) => `key:${path}` }));

// Two stamp layers with a turned, flipped, tinted and faded barrel on each.
function cellar() {
  const map = createMap("Cellar", 10, 10, 100);
  const layers = [createStampLayer("Props", 100), createStampLayer("Clutter", 100)];
  const barrel = (x: number): Stamp => ({
    ...createStamp("barrel.png", { x, y: 50 }, 0.5),
    rotation: 1,
    flipX: true,
    tint: "#808080",
    opacity: 0.7,
  });
  layers[0].stamps = [barrel(50)];
  layers[1].stamps = [barrel(150)];
  map.layers = layers;
  return { editor: new Editor(map), layers };
}

const all = (layers: StampLayer[]) => layers.flatMap((l) => l.stamps);
const crate = { path: "crate.png", pixelsPerCell: 200, weight: 1 };

describe("swapArt", () => {
  it("swaps the art of stamps on every layer and keeps where and how they lie", async () => {
    const { editor, layers } = cellar();
    const before = all(layers).map((s) => ({ ...s }));

    await swapArt(editor, before.map((s) => s.id), { groupId: null, assets: [crate] });

    expect(all(layers)).toEqual(before.map((s) => ({ ...s, asset: "key:crate.png" })));
  });

  it("swaps as one undo step", async () => {
    const { editor, layers } = cellar();
    const before = all(layers).map((s) => ({ ...s }));

    await swapArt(editor, before.map((s) => s.id), { groupId: null, assets: [crate] });
    editor.undo();

    expect(all(layers)).toEqual(before);
    expect(editor.canUndo).toBe(false);
  });
});

describe("swappedArt", () => {
  const stamp = { ...createStamp("barrel.png", { x: 0, y: 0 }, 0.5), id: "barrel" };

  it("sizes art drawn at other pixels per square to the same footprint", () => {
    const art = { key: "crate.png", pixelsPerCell: 100 };

    const changes = swappedArt([stamp], () => art, new Map([["barrel.png", 200]]));

    expect(changes.get("barrel")).toEqual({ asset: "crate.png", scale: 1 });
  });

  it("keeps the scale when the old art's pixels per square is not known", () => {
    const art = { key: "crate.png", pixelsPerCell: 100 };

    expect(swappedArt([stamp], () => art, new Map()).get("barrel")).toEqual({ asset: "crate.png", scale: 0.5 });
  });
});
