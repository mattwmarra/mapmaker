import { describe, expect, it, vi } from "vitest";
import { defaultExportSettings, type RenderTile } from "$lib/export/exportMap";
import { createMap } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { batchExports, batchFileName, exportBatch } from "./batchExport";
import { addVariant, showVariant } from "./variants";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/path", () => ({ join: async (...parts: string[]) => parts.join("/") }));

// A tavern with a base map, and a night variant with the ground hidden.
function tavern() {
  const editor = new Editor(createMap("Tavern", 4, 3, 100));
  editor.run(addVariant("Night"));
  editor.map.layers[0].visible = false;
  editor.run(showVariant(editor.map.variants[0].id));
  return editor;
}

describe("batchFileName", () => {
  it("names a file by map, variant, audience, grid and size", () => {
    const map = createMap("Tavern", 4, 3, 100);
    const settings = { ...defaultExportSettings(), audience: "gm" as const, grid: false, pixelsPerSquare: 140 };

    expect(batchFileName(map, map.variants[0], settings, "webp")).toBe("Tavern - Base - gm - gridless - 140px.webp");
  });

  it("leaves out characters a file name cannot hold", () => {
    const map = createMap("Inn: The Prancing Pony?", 4, 3, 100);
    const settings = { ...defaultExportSettings(), audience: "player" as const, grid: true, pixelsPerSquare: 70 };

    expect(batchFileName(map, { ...map.variants[0], name: "Night/Rain" }, settings, "png")).toBe(
      "Inn The Prancing Pony - NightRain - player - grid - 70px.png",
    );
  });
});

describe("batchExports", () => {
  it("lists every combination of the chosen variants, audiences, grids and sizes", () => {
    const { map } = tavern();
    const batch = {
      variants: map.variants.map((v) => v.id),
      audiences: ["gm" as const, "player" as const],
      grids: [true, false],
      pixelsPerSquare: [70, 140],
    };

    const exports = batchExports(map, defaultExportSettings(), batch);
    const names = exports.map((e) => batchFileName(map, e.variant, e.settings, "webp"));

    expect(names).toHaveLength(16);
    expect(names.slice(0, 3)).toEqual([
      "Tavern - Base - gm - grid - 70px.webp",
      "Tavern - Base - gm - grid - 140px.webp",
      "Tavern - Base - gm - gridless - 70px.webp",
    ]);
    expect(names.at(-1)).toBe("Tavern - Night - player - gridless - 140px.webp");
  });
});

describe("exportBatch", () => {
  it("renders each variant as it shows and puts the map back afterward", async () => {
    const editor = tavern();
    const variants = editor.map.variants.map((v) => v.id);
    const batch = { variants, audiences: ["player" as const], grids: [false], pixelsPerSquare: [70] };
    const groundShown: boolean[] = [];
    const renderTile = vi.fn<RenderTile>(async () => {
      groundShown.push(editor.map.layers[0].visible);
      return { pixels: new Uint8Array(4), width: 1 };
    });

    await exportBatch(editor, defaultExportSettings(), batch, "C:/maps", "webp", renderTile, () => {});

    expect(groundShown).toEqual([true, false]);
    expect(editor.map.layers[0].visible).toBe(true);
    expect(editor.map.shownVariant).toBe(editor.map.variants[0].id);
    const finished = invoke.mock.calls.filter(([command]) => command === "finish_image_export");
    const saved = finished.map(([, args]) => args.path);
    expect(saved).toEqual([
      "C:/maps/Tavern - Base - player - gridless - 70px.webp",
      "C:/maps/Tavern - Night - player - gridless - 70px.webp",
    ]);
  });
});
