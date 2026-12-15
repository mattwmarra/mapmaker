import type { BrushPainter } from "$lib/brush/brushTool";
import { loadPick, type LoadedAsset } from "$lib/assets/loadPick";
import type { Pick } from "$lib/assets/pick";
import type { Point } from "$lib/canvas/viewport";
import { addStamps, removeStamps } from "$lib/map/commands";
import { stampLayer, type Stamp } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import type { LastStroke } from "./lastStroke.svelte";
import { seededRandom, type ScatterSettings } from "./scatter";
import { dabStamps, randomSeed, type ScatterStroke } from "./stroke";

// Settings are read at the start of each stroke, so changes in the scatter bar apply without rebuilding the tool.
export function createScatterPainter(
  editor: Editor,
  pick: Pick | null,
  layerId: string,
  placeScale: number,
  settings: ScatterSettings,
  lastStroke: LastStroke,
): BrushPainter {
  const loaded = pick ? loadPick(pick) : new Map<string, LoadedAsset>();
  let stroke: ScatterStroke | null = null;
  let random = Math.random;
  let placed: Stamp[] = [];
  let erased = new Set<string>();

  const layer = () => stampLayer(editor.map, layerId);

  // The whole stroke so far is re-previewed on each dab, so it lands as one undo step on release.
  function scatterAt(at: Point, radius: number) {
    if (!stroke) return;
    stroke.dabs.push({ at, radius });
    // The layer already holds this stroke's stamps through the preview, so spacing applies to them too.
    const stamps = dabStamps(editor.map, stroke, stroke.dabs.length - 1, layer().stamps, random);
    placed.push(...stamps);
    if (stamps.length > 0) editor.preview(addStamps(layerId, [...placed]));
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
      // A plain copy, so placing thousands of stamps does not read through the reactive proxy each time.
      const scatter = { ...settings };
      const seed = randomSeed();
      random = seededRandom(seed);
      stroke = pick && !scatter.erase ? { layerId, pick, loaded, placeScale, settings: scatter, seed, dabs: [] } : null;
    },
    dab(at, radius) {
      if (settings.erase) eraseAt(at, radius);
      else scatterAt(at, radius);
    },
    end() {
      if (placed.length > 0 || erased.size > 0) editor.commitPreview();
      if (placed.length > 0) lastStroke.stroke = stroke;
    },
  };
}
