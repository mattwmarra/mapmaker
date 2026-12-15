import { describe, expect, it } from "vitest";
import type { LoadedAsset } from "$lib/assets/loadPick";
import { addStamps, updateLayer } from "$lib/map/commands";
import { createMap, stampLayer } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { createStamp } from "$lib/stamps/stamp";
import { LastStroke } from "./lastStroke.svelte";
import { defaultScatter } from "./scatter";
import { strokeStamps, type ScatterStroke } from "./stroke";

// A stroke of trees across a map of 100 pixel squares that already has a rock on it.
function scattered() {
  const map = createMap("Forest", 20, 20, 100);
  const layerId = map.layers[0].id;
  const rock = createStamp("rock", { x: 1000, y: 1000 }, 1);
  stampLayer(map, layerId).stamps.push(rock);
  const editor = new Editor(map);
  const lastStroke = new LastStroke(editor);
  const stroke: ScatterStroke = {
    layerId,
    pick: { groupId: null, assets: [{ path: "tree.png", pixelsPerCell: 100, weight: 1 }] },
    loaded: new Map([["tree.png", { key: "tree" } as LoadedAsset]]),
    placeScale: 1,
    settings: { ...defaultScatter(), density: 1 },
    seed: 7,
    dabs: [0, 1, 2, 3].map((i) => ({ at: { x: 500 + i * 300, y: 1000 }, radius: 300 })),
  };
  editor.run(addStamps(layerId, strokeStamps(editor.map, stroke)));
  lastStroke.stroke = stroke;
  const stamps = () => stampLayer(editor.map, layerId).stamps;
  return { editor, lastStroke, stroke, rock, stamps };
}

describe("LastStroke", () => {
  it("lays the stroke again in place of its own stamps, leaving the rest of the layer alone", () => {
    const { lastStroke, stroke, rock, stamps } = scattered();
    const trees = stamps().slice(1);

    lastStroke.relay({ ...stroke.settings, density: 2 }, stroke.seed);

    expect(stamps()[0]).toBe(rock);
    expect(stamps().length).toBeGreaterThan(trees.length + 1);
    expect(stamps().some((s) => trees.includes(s))).toBe(false);
    expect(stamps().slice(1).every((s) => s.asset === "tree")).toBe(true);
  });

  it("lays the same stamps for the same settings and seed", () => {
    const { lastStroke, stroke, stamps } = scattered();
    const places = () => stamps().map(({ x, y, rotation, scale }) => ({ x, y, rotation, scale }));
    const before = places();

    lastStroke.relay({ ...stroke.settings, density: 2 }, 8);
    lastStroke.relay(stroke.settings, stroke.seed);

    expect(places()).toEqual(before);
  });

  it("takes back the stroke and every change to it in one undo", () => {
    const { editor, lastStroke, stroke, rock, stamps } = scattered();

    lastStroke.relay({ ...stroke.settings, spacing: 2 }, stroke.seed);
    lastStroke.relay(stroke.settings, 12);
    editor.undo();

    expect(stamps()).toEqual([rock]);
    expect(editor.canUndo).toBe(false);
  });

  it("lets go of the stroke once anything else changes the map", () => {
    const { editor, lastStroke } = scattered();

    editor.run(updateLayer(editor.map.layers[0].id, { opacity: 0.5 }));

    expect(lastStroke.stroke).toBeNull();
  });
});
