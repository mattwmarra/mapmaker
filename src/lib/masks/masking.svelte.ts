import type { Action } from "$lib/actions/action";
import type { Brush } from "$lib/brush/brush";
import { createBrushTool } from "$lib/brush/brushTool";
import { createShapePainter } from "$lib/brush/shapePainter";
import type { CanvasTool } from "$lib/canvas/tool";
import { createFillTool } from "$lib/floors/fillTool";
import type { FloorDrawing } from "$lib/floors/floorTool";
import { updateLayer } from "$lib/map/commands";
import type { Layer, LayerMask, Shape } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import type { MenuEntry } from "$lib/ui/menu";
import { createShapeTool } from "$lib/shapes/shapeTool";
import { createMask, invertedMask, maskStroke } from "./mask";

// Like clicking a layer mask's thumbnail in Photoshop: while a layer's mask is the target, brushes and shapes paint on
// the mask instead of whatever the mode would draw. Hide and reveal stand for Photoshop's black and white.
export const masking = $state({
  layerId: null as string | null,
  drawing: "brush" as FloorDrawing,
  hides: true,
  // In squares.
  softness: 0.5,
  opacity: 1,
});

// X swaps hide and reveal, as it swaps black and white in Photoshop.
export const maskActions: Action[] = [
  {
    id: "mask.swap",
    label: "Swap Hide and Reveal",
    group: "Mask",
    scopes: ["mask"],
    keys: ["KeyX"],
    active: () => masking.hides,
    run: () => (masking.hides = !masking.hides),
  },
];

const maskOf = (editor: Editor, layerId: string) => editor.map.layers.find((l) => l.id === layerId)!.mask!;

export function createMaskTool(editor: Editor, layerId: string, brush: Brush, snapToGrid: boolean): CanvasTool {
  const stroke = (shape: Shape) =>
    maskStroke(shape, masking.hides, masking.softness * editor.map.cellSize, masking.opacity);
  const withStroke = (mask: LayerMask, shape: Shape) =>
    updateLayer(layerId, { mask: { ...mask, strokes: [...mask.strokes, stroke(shape)] } });
  if (masking.drawing === "brush") {
    const painter = createShapePainter(editor, () => {
      const before = maskOf(editor, layerId);
      return (shape) => withStroke(before, shape);
    });
    return createBrushTool(editor, brush, painter, masking.hides, undefined, masking);
  }
  // Filling a mask is Photoshop's fill with black or white: everything hidden or shown, and the strokes gone.
  if (masking.drawing === "fill") {
    return createFillTool(() =>
      editor.run(updateLayer(layerId, { mask: { ...maskOf(editor, layerId), shows: !masking.hides, strokes: [] } })),
    );
  }
  return createShapeTool(editor, masking.drawing, snapToGrid, (shape) => editor.run(withStroke(maskOf(editor, layerId), shape)));
}

// The layer menu's mask entries, as in Photoshop's Layer > Layer Mask.
export function maskMenu(editor: Editor, layer: Layer): MenuEntry[] {
  const set = (mask: LayerMask | null) => editor.run(updateLayer(layer.id, { mask }));
  const { mask } = layer;
  // A new mask is the target straight away, as in Photoshop, so the next stroke paints on it.
  const add = (shows: boolean) => {
    set(createMask(shows));
    masking.layerId = layer.id;
  };
  if (!mask) {
    return [
      { label: "Add Mask: Reveal All", action: () => add(true) },
      { label: "Add Mask: Hide All", action: () => add(false) },
    ];
  }
  return [
    { label: "Edit Mask", checked: masking.layerId === layer.id, action: () => (masking.layerId = layer.id) },
    { label: mask.on ? "Disable Mask" : "Enable Mask", action: () => set({ ...mask, on: !mask.on }) },
    { label: "Invert Mask", action: () => set(invertedMask(mask)) },
    {
      label: "Delete Mask",
      action: () => {
        if (masking.layerId === layer.id) masking.layerId = null;
        set(null);
      },
    },
  ];
}
