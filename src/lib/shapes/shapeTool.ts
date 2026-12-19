import { Graphics, Text } from "pixi.js";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import type { Shape } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import {
  corridorShape,
  ellipseShape,
  polygonShape,
  rectangleShape,
  sizeLabel,
  squared,
  typedSize,
  type ShapeKind,
} from "./shapes";

const ACCENT = 0x2680eb;
// Screen pixels, converted to map pixels at draw time so the outline and size readout look the same at any zoom.
const LINE_WIDTH = 2;
const HANDLE_SIZE = 8;
const READOUT_OFFSET = 14;
const REACH = 10;
const DOUBLE_CLICK_MS = 400;
// Screen pixels between lasso points, so a slow drag doesn't pile up thousands of them.
const LASSO_STEP = 4;

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const withoutRepeats = (points: Point[]) => points.filter((p, i) => i === 0 || distance(p, points[i - 1]) > 0);

// A typed size as it will be taken, in feet unless it says squares, such as "30 × 20 ft".
const typedLabel = (typed: string) =>
  `${typed.replace(/(sq?|ft?)$/, "").replace("x", " × ").trim()} ${typed.includes("s") ? "sq" : "ft"}`;

// Rectangles and ellipses are dragged corner to corner, Shift making them square. Polygons are clicked point by point,
// like walls, and a lasso is dragged freehand and closes on release. A corridor is clicked like a polygon but left open,
// as a path the width given in squares. Typing while dragging a rectangle or ellipse sets its size exactly, as "30", Tab,
// "20", Enter for 30 by 20 feet. What to do with the finished shape is up to the caller, so floors and rooms can
// share the tool.
export function createShapeTool(
  editor: Editor,
  kind: ShapeKind,
  snapToGrid: boolean,
  onshape: (shape: Shape) => void,
  corridorWidth = 1,
): CanvasTool {
  const outline = new Graphics();
  const readout = new Text({
    text: "",
    style: { fill: 0xffffff, fontFamily: "system-ui, sans-serif", fontSize: 12, stroke: { color: 0x1b1d22, width: 3 } },
  });
  let context: CanvasContext;
  let drag: { from: Point; to: Point; square: boolean } | null = null;
  let draft: Point[] | null = null;
  let lasso: Point[] | null = null;
  let typed = "";
  let cursor: Point | null = null;
  let lastClick = { at: { x: 0, y: 0 }, time: 0 };

  const px = () => 1 / context.zoom();

  // A corridor's middle snaps off the grid lines by as much as it takes for its sides to land on them.
  function snap(point: Point) {
    if (!snapToGrid) return point;
    const cell = editor.map.cellSize;
    const offset = kind === "corridor" ? ((corridorWidth / 2) % 1) * cell : 0;
    const snapped = (n: number) => Math.round((n - offset) / cell) * cell + offset;
    return { x: snapped(point.x), y: snapped(point.y) };
  }

  function drafted(points: Point[]) {
    return kind === "corridor" ? corridorShape(points, corridorWidth * editor.map.cellSize) : polygonShape(points);
  }

  // A typed size grows from the start toward the side the pointer is on.
  function corner(from: Point, to: Point, square: boolean) {
    const size = typedSize(typed, editor.map.cellSize);
    if (!size) return square ? squared(from, to) : to;
    const height = size.height ?? (square ? size.width : Math.abs(to.y - from.y));
    return { x: from.x + (to.x < from.x ? -size.width : size.width), y: from.y + (to.y < from.y ? -height : height) };
  }

  function dragged() {
    if (!drag) return null;
    const to = corner(drag.from, drag.to, drag.square);
    if (to.x === drag.from.x || to.y === drag.from.y) return null;
    return kind === "ellipse" ? ellipseShape(drag.from, to) : rectangleShape(drag.from, to);
  }

  // A dragged shape is measured across and down, and a polygon along the side being drawn.
  function measure() {
    const cell = editor.map.cellSize;
    if (drag) {
      const to = corner(drag.from, drag.to, drag.square);
      const size = dragged() ? sizeLabel([Math.abs(to.x - drag.from.x), Math.abs(to.y - drag.from.y)], cell) : "";
      if (typed) return { at: to, text: `${typedLabel(typed)}\n${size}`.trim() };
      if (size) return { at: to, text: size };
    }
    if (draft && cursor) return { at: cursor, text: sizeLabel([distance(draft[draft.length - 1], cursor)], cell) };
    return null;
  }

  function draw() {
    outline.clear();
    const drafting = draft && cursor && withoutRepeats([...draft, cursor]);
    const shape =
      dragged() ?? (drafting && drafting.length > 1 ? drafted(drafting) : lasso && polygonShape(lasso));
    if (shape) {
      outline
        .poly(shape[0][0].flat())
        .fill({ color: ACCENT, alpha: 0.15 })
        .stroke({ color: ACCENT, width: LINE_WIDTH * px(), join: "round" });
    }
    if (draft) {
      const size = HANDLE_SIZE * px();
      outline.rect(draft[0].x - size / 2, draft[0].y - size / 2, size, size);
      outline.fill(0xffffff).stroke({ color: ACCENT, width: 1, pixelLine: true });
    }
    const size = measure();
    readout.visible = size !== null;
    if (!size) return;
    readout.text = size.text;
    readout.scale.set(px());
    readout.position.set(size.at.x + READOUT_OFFSET * px(), size.at.y + READOUT_OFFSET * px());
  }

  function finishPolygon(points: Point[]) {
    draft = null;
    const corners = withoutRepeats(points);
    if (corners.length >= (kind === "corridor" ? 2 : 3)) onshape(drafted(corners));
    draw();
  }

  // Double-clicks are measured against where the last click landed, since snapping can move the point it placed.
  function addPoint(point: Point) {
    const now = performance.now();
    const doubleClick = now - lastClick.time < DOUBLE_CLICK_MS && distance(point, lastClick.at) <= REACH * px();
    lastClick = { at: point, time: now };
    if (!draft) {
      draft = [snap(point)];
      return draw();
    }
    if (doubleClick) return finishPolygon(draft);
    // Compared after snapping, since the first point itself was snapped, possibly further away than reach.
    const at = snap(point);
    if (kind === "polygon" && draft.length > 2 && distance(at, draft[0]) <= REACH * px()) return finishPolygon(draft);
    draft.push(at);
    draw();
  }

  function finishDrag() {
    const shape = dragged() ?? (lasso && lasso.length >= 3 ? polygonShape(lasso) : null);
    drag = null;
    lasso = null;
    typed = "";
    if (shape) onshape(shape);
    draw();
  }

  // Digits are read from the key rather than the character, so they type with Shift held for a square, and on layouts
  // such as AZERTY where the top row needs Shift for them. A letter only counts once a number is under way, which
  // leaves X to the eraser.
  function typeSize(event: KeyboardEvent) {
    if (event.ctrlKey || event.altKey || event.metaKey) return false;
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1];
    const key = event.key.toLowerCase();
    if (digit) typed += digit;
    else if (key === "." || (typed && /^[xsqft]$/.test(key))) typed += key;
    else if (typed && key === "tab") typed += "x";
    else if (typed && key === "backspace") typed = typed.slice(0, -1);
    else if (typed && key === "escape") typed = "";
    else if (typed && key === "enter") finishDrag();
    else return false;
    return true;
  }

  // Caught on the way down and kept from the page while a shape is under way, where digits would switch modes, Tab
  // would toggle Edit mode, Esc would also clear the selection and Backspace delete it.
  function onKeyDown(event: KeyboardEvent) {
    if (event.target instanceof HTMLInputElement) return;
    if (drag && (kind === "rectangle" || kind === "ellipse") && typeSize(event)) {
      event.stopPropagation();
      event.preventDefault();
      return draw();
    }
    if (!draft) return;
    if (event.key === "Enter") finishPolygon(draft);
    else if (event.key === "Escape") draft = null;
    else if (event.key === "Backspace" || event.key === "Delete") draft = draft.length > 1 ? draft.slice(0, -1) : null;
    else return;
    event.stopPropagation();
    event.preventDefault();
    draw();
  }

  return {
    attach(canvas) {
      context = canvas;
      context.overlay.addChild(outline, readout);
      context.setCursor("crosshair");
      window.addEventListener("keydown", onKeyDown, true);
    },
    detach() {
      window.removeEventListener("keydown", onKeyDown, true);
      context.setCursor("");
      outline.destroy();
      readout.destroy();
    },
    down(point, event) {
      if (kind === "polygon" || kind === "corridor") return addPoint(point);
      if (kind === "lasso") {
        lasso = [point];
        return;
      }
      const from = snap(point);
      drag = { from, to: from, square: event.shiftKey };
      typed = "";
    },
    move(point, event) {
      if (lasso && distance(point, lasso[lasso.length - 1]) >= LASSO_STEP * px()) lasso.push(point);
      if (drag) drag = { ...drag, to: snap(point), square: event.shiftKey };
      cursor = draft ? snap(point) : null;
      draw();
    },
    up: finishDrag,
    leave() {
      cursor = null;
      draw();
    },
    viewChanged: draw,
  };
}
