import { describe, expect, it, vi } from "vitest";
import { createLabelLayer, createMap } from "$lib/map/document";
import { defaultExportSettings, exportMap, exportSize, imageTiles, type RenderTile } from "./exportMap";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

describe("exportSize", () => {
  it("scales the map to the chosen pixels per square", () => {
    expect(exportSize(createMap("Crypt", 30, 20, 256), 128)).toEqual({ scale: 0.5, width: 3840, height: 2560 });
  });
});

describe("imageTiles", () => {
  it("covers the image with full tiles and narrower ones at the right and bottom edges", () => {
    expect(imageTiles(250, 120, 100)).toEqual([
      { x: 0, y: 0, width: 100, height: 100 },
      { x: 100, y: 0, width: 100, height: 100 },
      { x: 200, y: 0, width: 50, height: 100 },
      { x: 0, y: 100, width: 100, height: 20 },
      { x: 100, y: 100, width: 100, height: 20 },
      { x: 200, y: 100, width: 50, height: 20 },
    ]);
  });
});

describe("exportMap", () => {
  function withGmNotes() {
    const map = createMap("Crypt", 30, 20, 256);
    map.layers.push({ ...createLabelLayer("GM notes"), gmOnly: true });
    return map;
  }

  const renderer = () => vi.fn<RenderTile>(async () => ({ pixels: new Uint8Array(4), width: 1 }));

  it("leaves GM-only layers out of the image by default", async () => {
    const renderTile = renderer();

    await exportMap(withGmNotes(), defaultExportSettings(), "crypt.webp", renderTile, () => {});

    expect(renderTile).toHaveBeenCalled();
    for (const [, , , , withGmOnly] of renderTile.mock.calls) expect(withGmOnly).toBe(false);
  });

  it("keeps GM-only layers in the image when asked to", async () => {
    const renderTile = renderer();
    const settings = { ...defaultExportSettings(), gmOnlyLayers: true };

    await exportMap(withGmNotes(), settings, "crypt.webp", renderTile, () => {});

    for (const [, , , , withGmOnly] of renderTile.mock.calls) expect(withGmOnly).toBe(true);
  });
});
