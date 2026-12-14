import { describe, expect, it } from "vitest";
import { createLight, defaultLightSettings } from "$lib/lighting/light";
import { createLightingLayer, createMap, type Light } from "$lib/map/document";
import { ANIMATION_SIZE, fittingPixelsPerSquare } from "./animatedExport";
import { defaultExportSettings, exportSize } from "./exportMap";
import { exportNotes } from "./exportNotes";

function cavern(changes: Partial<Light> = {}) {
  const map = createMap("Cavern", 40, 25, 256);
  const torch = { ...createLight(defaultLightSettings(), { x: 0, y: 0 }, { x: 512, y: 0 }), ...changes };
  map.layers.push({ ...createLightingLayer("Lighting"), lights: [torch] });
  return map;
}

const video = (pixelsPerSquare: number) => ({ ...defaultExportSettings(), format: "webm" as const, pixelsPerSquare });

describe("fittingPixelsPerSquare", () => {
  it("fits the map's longer side within the size a video starts at", () => {
    const map = cavern();
    const { width, height } = exportSize(map, fittingPixelsPerSquare(map));
    expect(width).toBeLessThanOrEqual(ANIMATION_SIZE);
    expect(width).toBeGreaterThan(ANIMATION_SIZE - 40);
    expect(height).toBeLessThan(width);
  });
});

describe("exportNotes for an animated WebM", () => {
  it("warns about a video larger than the size it starts at", () => {
    expect(exportNotes(cavern({ flicker: 0.5 }), video(140))).toEqual([
      `Over ${ANIMATION_SIZE} px on a side, the video is slow to export and heavy for a tabletop to play`,
    ]);
  });

  it("warns when no light moves", () => {
    expect(exportNotes(cavern(), video(50))).toEqual(["No light flickers or pulses, so every frame is the same"]);
  });

  it("says nothing when the size fits and a light pulses", () => {
    expect(exportNotes(cavern({ pulse: 0.3 }), video(50))).toEqual([]);
  });
});
