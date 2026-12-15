import { Graphics } from "pixi.js";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import type { Selection } from "$lib/edit/selection";
import { addLights, removeLights, updateLights, type LightProps } from "$lib/map/commands";
import { lightingLayer, newId, type Light } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import type { MenuEntry } from "$lib/ui/menu";
import { edgeAimedAt, edgeHandle, edgeLight, edgeLine, edgeSweep } from "./edge";
import { createLight, lightAt as lightUnder, lightEnd, lightReach, lightStart, type LightSettings } from "./light";
import { visionCheck, visionHeld, VisionView } from "./vision.svelte";

const ACCENT = 0xd9a441;
// Screen pixels, converted to map pixels at draw time so handles stay the same size at any zoom.
const HANDLE_SIZE = 8;
export const HANDLE_REACH = 10;
// A press that moves less than this, in screen pixels, places a light of the default size.
const CLICK_SLOP = 6;
// Screen pixels between the points kept from a traced edge.
const TRACE_STEP = 6;
const DEFAULT_REACH_SQUARES = 3;

type Handle = "start" | "end" | "width" | "spread" | "cast";

type Gesture =
  | { kind: "create"; from: Point; light: Light }
  | { kind: "trace"; id: string; line: Point[] }
  | { kind: "handle"; handle: Handle; original: Light }
  | { kind: "move"; from: Point; original: Light };

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const direction = (light: Light) => Math.atan2(light.y2 - light.y1, light.x2 - light.x1);
const along = (from: Point, angle: number, length: number) => ({
  x: from.x + Math.cos(angle) * length,
  y: from.y + Math.sin(angle) * length,
});

// Knobs for the settings a shape has beyond its two points: a line's width, a cone's spread, and the way and length an
// edge casts.
function extraHandle(light: Light): { handle: Handle; at: Point } | null {
  if (light.shape === "edge") return { handle: "cast", at: edgeHandle(light) };
  if (light.shape === "line") {
    const middle = { x: (light.x1 + light.x2) / 2, y: (light.y1 + light.y2) / 2 };
    return { handle: "width", at: along(middle, direction(light) - Math.PI / 2, light.width) };
  }
  if (light.shape === "cone") {
    const edge = direction(light) + (light.spread * Math.PI) / 360;
    return { handle: "spread", at: along(lightStart(light), edge, lightReach(light)) };
  }
  return null;
}

function outline(g: Graphics, light: Light) {
  const start = lightStart(light);
  const end = lightEnd(light);
  const angle = direction(light);
  switch (light.shape) {
    case "circle":
      g.circle(start.x, start.y, lightReach(light));
      break;
    case "cone": {
      const half = (light.spread * Math.PI) / 360;
      g.moveTo(start.x, start.y).arc(start.x, start.y, lightReach(light), angle - half, angle + half).closePath();
      break;
    }
    case "line": {
      const side = along(end, angle + Math.PI / 2, light.width);
      g.moveTo(side.x - end.x + start.x, side.y - end.y + start.y)
        .lineTo(side.x, side.y)
        .arc(end.x, end.y, light.width, angle + Math.PI / 2, angle - Math.PI / 2, true)
        .arc(start.x, start.y, light.width, angle - Math.PI / 2, angle - (3 * Math.PI) / 2, true)
        .closePath();
      break;
    }
    case "edge": {
      const line = edgeLine(light);
      const sweep = edgeSweep(light);
      const far = line.map((p) => ({ x: p.x + sweep.x, y: p.y + sweep.y }));
      g.poly([...line, ...far.reverse()].flatMap((p) => [p.x, p.y]));
      break;
    }
    case "gradient":
      g.moveTo(start.x, start.y).lineTo(end.x, end.y);
      for (const at of [start, end]) {
        const a = along(at, angle + Math.PI / 2, lightReach(light) / 2);
        const b = along(at, angle - Math.PI / 2, lightReach(light) / 2);
        g.moveTo(a.x, a.y).lineTo(b.x, b.y);
      }
  }
}

export function createLightTool(editor: Editor, layerId: string, selection: Selection, settings: LightSettings): CanvasTool {
  const outlines = new Graphics();
  const vision = new VisionView();
  let context: CanvasContext;
  let gesture: Gesture | null = null;
  let pointer: Point | null = null;
  let visionKeyDown = false;
  let unsubscribe: (() => void)[] = [];

  const layer = () => lightingLayer(editor.map, layerId);
  const px = () => 1 / context.zoom();
  const selected = () => layer().lights.find((l) => selection.ids.has(l.id)) ?? null;

  function handleAt(point: Point): Handle | null {
    const light = selected();
    if (!light) return null;
    const reach = HANDLE_REACH * px();
    const extra = extraHandle(light);
    if (extra && distance(point, extra.at) <= reach) return extra.handle;
    // An edge's start and end only place its line and its way, which the edge's own knob and a move cover.
    if (light.shape === "edge") return null;
    if (distance(point, lightEnd(light)) <= reach) return "end";
    if (distance(point, lightStart(light)) <= reach) return "start";
    return null;
  }

  // Searches from the top, so the light drawn last is the one you get.
  function lightAt(point: Point) {
    return lightUnder(layer().lights, point, HANDLE_REACH * px());
  }

  function draw() {
    outlines.clear();
    const light = selected();
    for (const other of layer().lights) {
      if (other === light) continue;
      outline(outlines, other);
      outlines.stroke({ color: 0xffffff, width: 1, alpha: 0.35, pixelLine: true });
      // Lights are picked by their source, so it is marked.
      outlines.circle(other.x1, other.y1, (HANDLE_SIZE / 3) * px()).fill({ color: 0xffffff, alpha: 0.6 });
    }
    if (!light) return;
    outline(outlines, light);
    outlines.stroke({ color: ACCENT, width: 1, pixelLine: true });
    const size = HANDLE_SIZE * px();
    for (const at of light.shape === "edge" ? [] : [lightStart(light), lightEnd(light)]) {
      outlines.rect(at.x - size / 2, at.y - size / 2, size, size);
    }
    outlines.fill(0xffffff).stroke({ color: ACCENT, width: 1, pixelLine: true });
    const extra = extraHandle(light);
    if (extra) {
      outlines.circle(extra.at.x, extra.at.y, size / 2 + px()).fill(0xffffff).stroke({ color: ACCENT, width: 1, pixelLine: true });
    }
  }

  function showVision() {
    if (pointer && (visionCheck.on || visionKeyDown)) vision.show(pointer, editor.map, context.scene.solidOutlines(editor.map));
    else vision.hide();
  }

  // What a click without a drag makes, since a light with no reach would be invisible.
  function defaultLight(light: Light): Light {
    const reach = DEFAULT_REACH_SQUARES * editor.map.cellSize;
    return { ...light, x2: light.x1 + reach, y2: light.y1 };
  }

  // An edge placed from the menu has no drag to trace, so it gets a straight line.
  function placedLight(point: Point): Light {
    const reach = DEFAULT_REACH_SQUARES * editor.map.cellSize;
    if (settings.shape === "edge") return edgeLight(settings, [point, { x: point.x + reach, y: point.y }]);
    return defaultLight(createLight(settings, point, point));
  }

  function addLight(light: Light) {
    editor.run(addLights(layerId, [light]));
    selection.set([light.id]);
  }

  function previewChange(id: string, changes: Partial<LightProps>) {
    editor.preview(updateLights(layerId, new Map([[id, changes]])));
  }

  function dragHandle(handle: Handle, original: Light, point: Point) {
    switch (handle) {
      case "start":
        return previewChange(original.id, { x1: point.x, y1: point.y });
      case "end":
        return previewChange(original.id, { x2: point.x, y2: point.y });
      case "cast":
        return previewChange(original.id, edgeAimedAt(original, point));
      case "width": {
        const middle = { x: (original.x1 + original.x2) / 2, y: (original.y1 + original.y2) / 2 };
        return previewChange(original.id, { width: Math.max(distance(middle, point), px()) });
      }
      case "spread": {
        const turn = Math.atan2(point.y - original.y1, point.x - original.x1) - direction(original);
        const off = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
        return previewChange(original.id, { spread: Math.max(1, Math.min(359, (off * 360) / Math.PI)) });
      }
    }
  }

  return {
    attach(canvas) {
      context = canvas;
      context.overlay.addChild(vision.container, outlines);
      unsubscribe = [
        editor.subscribe(() => {
          selection.retain(new Set(layer().lights.map((l) => l.id)));
          draw();
        }),
        selection.subscribe(draw),
        visionHeld.subscribe((held) => {
          visionKeyDown = held;
          showVision();
        }),
      ];
    },
    detach() {
      this.up();
      for (const stop of unsubscribe) stop();
      outlines.destroy();
      vision.destroy();
    },
    down(point, event) {
      const handle = handleAt(point);
      const light = selected();
      if (handle && light) {
        gesture = { kind: "handle", handle, original: { ...light } };
        return;
      }
      // Alt draws a new light even inside another.
      const hit = event.altKey ? null : lightAt(point);
      if (hit) {
        selection.set([hit.id]);
        gesture = { kind: "move", from: point, original: { ...hit } };
        return;
      }
      selection.set([]);
      if (settings.shape === "edge") {
        gesture = { kind: "trace", id: newId(), line: [point] };
        return;
      }
      gesture = { kind: "create", from: point, light: createLight(settings, point, point) };
    },
    move(point, event) {
      pointer = point;
      showVision();
      if (!gesture) {
        context.setCursor(handleAt(point) ? "pointer" : !event.altKey && lightAt(point) ? "move" : "crosshair");
        return;
      }
      switch (gesture.kind) {
        case "create":
          gesture.light = { ...gesture.light, x2: point.x, y2: point.y };
          editor.preview(addLights(layerId, [gesture.light]));
          break;
        case "trace":
          // Points closer than this add nothing to the line's shape, only to what the shader has to check.
          if (distance(point, gesture.line[gesture.line.length - 1]) < TRACE_STEP * px()) break;
          gesture.line.push(point);
          editor.preview(addLights(layerId, [{ ...edgeLight(settings, gesture.line), id: gesture.id }]));
          break;
        case "handle":
          dragHandle(gesture.handle, gesture.original, point);
          break;
        case "move": {
          const dx = point.x - gesture.from.x;
          const dy = point.y - gesture.from.y;
          const { id, x1, y1, x2, y2 } = gesture.original;
          previewChange(id, { x1: x1 + dx, y1: y1 + dy, x2: x2 + dx, y2: y2 + dy });
        }
      }
    },
    up() {
      const finished = gesture;
      gesture = null;
      if (finished?.kind === "create") {
        let { light } = finished;
        if (distance(finished.from, lightEnd(light)) < CLICK_SLOP * px()) {
          light = defaultLight(light);
          editor.preview(addLights(layerId, [light]));
        }
        editor.commitPreview();
        selection.set([light.id]);
        return;
      }
      if (finished?.kind === "trace") {
        // A click without a drag draws no line.
        if (finished.line.length < 2) return;
        editor.commitPreview();
        selection.set([finished.id]);
        return;
      }
      editor.commitPreview();
    },
    leave() {
      pointer = null;
      showVision();
    },
    viewChanged: draw,
    menu(point): MenuEntry[] {
      const hit = lightAt(point);
      if (!hit) {
        return [
          { label: "Add Light Here", action: () => addLight(placedLight(point)) },
          { label: "Deselect", shortcutId: "selection.escape", disabled: selection.ids.size === 0, action: () => selection.set([]) },
        ];
      }
      selection.set([hit.id]);
      const half = editor.map.cellSize / 2;
      const { x1, y1, x2, y2 } = hit;
      return [
        { label: "Duplicate", action: () => addLight({ ...hit, id: newId(), stamp: null, x1: x1 + half, y1: y1 + half, x2: x2 + half, y2: y2 + half }) },
        {
          label: "Global",
          checked: hit.global,
          action: () => editor.run(updateLights(layerId, new Map([[hit.id, { global: !hit.global }]]))),
        },
        "separator",
        { label: "Delete", shortcutId: "selection.delete", action: () => editor.run(removeLights(layerId, [hit.id])) },
      ];
    },
  };
}
