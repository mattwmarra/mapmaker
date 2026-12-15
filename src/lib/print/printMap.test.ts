import { invoke } from "@tauri-apps/api/core";
import { describe, expect, it, vi } from "vitest";
import { defaultExportSettings, type ExportSettings, type RenderTile } from "$lib/export/exportMap";
import { createMap } from "$lib/map/document";
import { PRINT_DPI, printMap } from "./printMap";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

async function print(changes: Partial<ExportSettings>) {
  vi.mocked(invoke).mockClear();
  const renderTile = vi.fn<RenderTile>(async () => ({ pixels: new Uint8Array(4), width: 1 }));
  const settings = { ...defaultExportSettings(), format: "pdf" as const, ...changes };
  await printMap(createMap("Crypt", 30, 20, 256), settings, "crypt.pdf", renderTile, () => {});
  return renderTile;
}

describe("printMap", () => {
  it("renders the map at one inch per square at print resolution", async () => {
    await print({});

    expect(invoke).toHaveBeenCalledWith("begin_export", { width: 30 * PRINT_DPI, height: 20 * PRINT_DPI });
  });

  it("leaves the grid out of the image and has Rust draw it on the sheets", async () => {
    const renderTile = await print({ grid: true });

    for (const [, , withGrid] of renderTile.mock.calls) expect(withGrid).toBe(false);
    expect(invoke).toHaveBeenLastCalledWith("finish_print_export", {
      path: "crypt.pdf",
      dpi: PRINT_DPI,
      sheets: { paper: "letter", landscape: false, overlapMm: 5 },
      grid: true,
    });
  });

  it("leaves floors and lighting out when saving ink", async () => {
    const renderTile = await print({ inkSaver: true, bakeLighting: true });

    expect(renderTile).toHaveBeenCalled();
    for (const [, , , withLighting, , inkSaver] of renderTile.mock.calls) {
      expect(withLighting).toBe(false);
      expect(inkSaver).toBe(true);
    }
  });
});
