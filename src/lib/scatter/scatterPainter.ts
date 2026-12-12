import type { BrushPainter } from "$lib/brush/brushTool";
import { loadPick, type LoadedAsset } from "$lib/assets/loadPick";
import { drawAsset, type Pick } from "$lib/assets/pick";
import type { Point } from "$lib/canvas/viewport";
import { addStamps, removeStamps } from "$lib/map/commands";
import type { Stamp } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { createStamp, stampScale } from "$lib/stamps/stamp";
import { roundRandomly, scatterPoints, variation, type ScatterSettings } from "./scatter";

// Settings are read on every dab, so changes in the scatter bar apply without rebuilding the tool.
export function createScatterPainter(
  editor: Editor,
  pick: Pick | null,
  layerId: string,
  placeScale: number,
  settings: ScatterSettings,
): BrushPainter {
  const loaded = pick ? loadPick(pick) : new Map<string, LoadedAsset>();
  let placed: Stamp[] = [];
  let erased = new Set<string>();
  let firstDab = true;

  function layer() {
    const found = editor.map.layers.find((l) => l.id === layerId);
    if (!found) throw new Error(`No layer with id ${layerId}`);
    return found;
  }

  // The whole stroke so far is re-previewed on each dab, so it lands as one undo step on release.
  function scatterAt(at: Point, radius: number) {
    if (!pick) return;
    // A plain copy, so placing thousands of stamps does not read through the reactive proxy each time.
    const scatter = { ...settings };
    const cell = editor.map.cellSize;
    // The first dab covers its whole circle; each later one adds the band swept since the dab before.
    const area = firstDab ? Math.PI * radius * radius : 2 * radius * radius;
    const count = roundRandomly((scatter.density * area) / (cell * cell));
    // The layer already holds this stroke's stamps through the preview, so spacing applies to them too.
    const { width, height } = editor.map;
    const spots = scatterPoints(at, radius, count, scatter.spacing * cell, layer().stamps).filter(
      (s) => s.x >= 0 && s.y >= 0 && s.x <= width && s.y <= height,
    );
    for (const spot of spots) {
      const drawn = drawAsset(pick);
      const asset = loaded.get(drawn.path);
      if (!asset) continue;
      const { scale, ...varied } = variation(scatter);
      const size = stampScale(cell, drawn.pixelsPerCell) * placeScale * scale;
      placed.push({ ...createStamp(asset.key, spot, size), ...varied });
    }
    if (spots.length > 0) editor.preview(addStamps(layerId, [...placed]));
  }

  // With assets picked, only those are erased, so a pass of the tree eraser leaves the rocks alone.
  function eraseAt(at: Point, radius: number) {
    const keys = new Set([...loaded.values()].map((a) => a.key));
    const before = erased.size;
    for (const stamp of layer().stamps) {
      if (Math.hypot(stamp.x - at.x, stamp.y - at.y) > radius) continue;
      if (!pick || keys.has(stamp.asset)) erased.add(stamp.id);
    }
    if (erased.size > before) editor.preview(removeStamps(layerId, [...erased]));
  }

  return {
    // One dab per radius dragged; density decides how many stamps each one adds.
    spacing: (radius) => radius,
    begin() {
      placed = [];
      erased = new Set();
      firstDab = true;
    },
    dab(at, radius) {
      if (settings.erase) eraseAt(at, radius);
      else scatterAt(at, radius);
      firstDab = false;
    },
    end() {
      if (placed.length > 0 || erased.size > 0) editor.commitPreview();
    },
  };
}
