import { Graphics } from "pixi.js";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { snapPoint } from "$lib/grid/snap";
import { setPaths } from "$lib/map/commands";
import { newId, pathLayer, type Path } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { centerLine } from "./path";

const ACCENT = 0x2680eb;
// Screen pixels, converted to map pixels at draw time so handles look the same at any zoom.
const HANDLE_SIZE = 8;
const REACH = 10;
const DOUBLE_CLICK_MS = 400;

// What the next path is drawn with.
export interface PathSettings {
  // In squares.
  width: number;
  smooth: boolean;
  fadeEnds: boolean;
  blocksLight: boolean;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const withoutRepeats = (points: Point[]) => points.filter((p, i) => i === 0 || distance(p, points[i - 1]) > 0);

// Click to add points, or press and drag to place one while watching the curve bend to it. Double-click, Enter or
// clicking the first point finishes, Esc cancels and Backspace takes back the last point. The path is laid as it is
// drawn, so it shows in its own art throughout, and lands as one undo step once finished.
export function createPathTool(
  editor: Editor,
  layerId: string,
  settings: PathSettings,
  asset: string,
  snapToGrid: boolean,
): CanvasTool {
  const handles = new Graphics();
  let context: CanvasContext;
  let id = newId();
  let draft: Point[] | null = null;
  let pressed = false;
  let cursor: Point | null = null;
  let lastClick = { at: { x: 0, y: 0 }, time: 0 };

  const px = () => 1 / context.zoom();
  const width = () => settings.width * editor.map.cellSize;

  // Like a corridor, the middle snaps off the grid lines by as much as it takes for the edges to land on them.
  function snap(point: Point) {
    return snapToGrid ? snapPoint(point, { width: width(), height: width() }, editor.map.cellSize) : point;
  }

  function path(points: Point[], closed: boolean): Path {
    return { id, asset, points, width: width(), smooth: settings.smooth, closed, fadeEnds: settings.fadeEnds, blocksLight: settings.blocksLight };
  }

  // The layer's paths without the one being drawn, which may already be on it as a preview.
  const others = () => pathLayer(editor.map, layerId).paths.filter((p) => p.id !== id);

  function draw() {
    handles.clear();
    const points = draft && withoutRepeats(cursor && !pressed ? [...draft, cursor] : draft);
    if (!draft || !points) return;
    if (points.length > 1) {
      editor.preview(setPaths(layerId, [...others(), path(points, false)]));
      // The art may still be loading, or too faint to follow, so the line it runs along shows too.
      handles.poly(centerLine(path(points, false)).flatMap((p) => [p.x, p.y]), false);
      handles.stroke({ color: ACCENT, width: 1, alpha: 0.8, pixelLine: true });
    } else {
      editor.cancelPreview();
    }
    const size = HANDLE_SIZE * px();
    for (const p of draft) handles.rect(p.x - size / 2, p.y - size / 2, size, size);
    handles.fill(ACCENT).stroke({ color: 0xffffff, width: 1, pixelLine: true });
    // The first point closes the path when clicked, so it stands out from the rest.
    handles.rect(draft[0].x - size / 2, draft[0].y - size / 2, size, size);
    handles.fill(0xffffff).stroke({ color: ACCENT, width: 1, pixelLine: true });
  }

  function finish(closed: boolean) {
    const points = draft && withoutRepeats(draft);
    draft = null;
    handles.clear();
    if (!points || points.length < 2) return editor.cancelPreview();
    editor.preview(setPaths(layerId, [...others(), path(points, closed)]));
    editor.commitPreview();
    id = newId();
  }

  function cancel() {
    draft = null;
    editor.cancelPreview();
    draw();
  }

  // Double-clicks are measured against where the last click landed, since snapping can move the point it placed.
  function addPoint(point: Point) {
    const now = performance.now();
    const doubleClick = now - lastClick.time < DOUBLE_CLICK_MS && distance(point, lastClick.at) <= REACH * px();
    lastClick = { at: point, time: now };
    const at = snap(point);
    if (!draft) draft = [at];
    else if (doubleClick) return finish(false);
    else if (draft.length > 2 && distance(at, draft[0]) <= REACH * px()) return finish(true);
    else draft.push(at);
    pressed = true;
    draw();
  }

  // Caught on the way down and kept from the page while a path is under way, where Esc would also clear the selection
  // and Backspace delete it.
  function onKeyDown(event: KeyboardEvent) {
    if (!draft || event.target instanceof HTMLInputElement) return;
    if (event.key === "Enter") finish(false);
    else if (event.key === "Escape") cancel();
    else if (event.key === "Backspace" || event.key === "Delete") {
      if (draft.length > 1) {
        draft.pop();
        draw();
      } else cancel();
    } else return;
    event.stopPropagation();
    event.preventDefault();
  }

  return {
    attach(canvas) {
      context = canvas;
      context.overlay.addChild(handles);
      context.setCursor("crosshair");
      window.addEventListener("keydown", onKeyDown, true);
    },
    detach() {
      window.removeEventListener("keydown", onKeyDown, true);
      if (draft) editor.cancelPreview();
      context.setCursor("");
      handles.destroy();
    },
    down(point) {
      addPoint(point);
    },
    move(point) {
      cursor = snap(point);
      if (draft && pressed) draft[draft.length - 1] = cursor;
      draw();
    },
    up() {
      pressed = false;
      draw();
    },
    leave() {
      cursor = null;
      draw();
    },
    viewChanged: draw,
  };
}
