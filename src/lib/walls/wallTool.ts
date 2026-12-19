import { Graphics } from "pixi.js";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import type { Selection } from "$lib/edit/selection";
import { addDoors, addWalls, updateDoors, updateWalls } from "$lib/map/commands";
import { newId, type Door, type Wall } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { DOOR_COLOR, traceDoor, WALL_COLOR } from "./sightLines.svelte";
import { cleanWallPoints, doorEnds, isClosed, snapWallPoint, wallOrDoorAt, type Picked, type WallSettings } from "./walls";

const ACCENT = 0x2680eb;
// Screen pixels, converted to map pixels at draw time so lines and handles stay the same size at any zoom.
const LINE_WIDTH = 3;
const HANDLE_SIZE = 8;
const REACH = 10;
const DOUBLE_CLICK_MS = 400;

// A handle is a point of the selected wall, or 0 and 1 for a door's ends.
type Gesture =
  | { kind: "door"; from: Point; door: Door; under: Picked | null }
  | { kind: "handle"; index: number; original: Wall | Door }
  | { kind: "move"; from: Point; original: Wall | Door };

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const isDoor = (item: Wall | Door): item is Door => "open" in item;
// A closed wall's last point is its first, so it gets no handle of its own.
const handlePoints = (item: Wall | Door) =>
  isDoor(item) ? doorEnds(item) : isClosed(item) ? item.points.slice(0, -1) : item.points;

function movePoint(item: Wall | Door, index: number, to: Point): Partial<Wall> | Partial<Door> {
  if (isDoor(item)) return index === 0 ? { x1: to.x, y1: to.y } : { x2: to.x, y2: to.y };
  const points = item.points.map((p, i) => (i === index ? to : p));
  if (index === 0 && isClosed(item)) points[points.length - 1] = to;
  return { points };
}

function shifted(item: Wall | Door, dx: number, dy: number): Partial<Wall> | Partial<Door> {
  if (isDoor(item)) return { x1: item.x1 + dx, y1: item.y1 + dy, x2: item.x2 + dx, y2: item.y2 + dy };
  return { points: item.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
}

export function createWallTool(
  editor: Editor,
  selection: Selection,
  settings: WallSettings,
  snapToGrid: boolean,
): CanvasTool {
  const lines = new Graphics();
  let context: CanvasContext;
  let gesture: Gesture | null = null;
  // The wall being drawn, one click per point, until it is finished or closed.
  let draft: Point[] | null = null;
  let cursor: Point | null = null;
  let lastClick = { at: { x: 0, y: 0 }, time: 0 };
  let unsubscribe: (() => void)[] = [];

  const px = () => 1 / context.zoom();
  const selected = () =>
    editor.map.walls.find((w) => selection.ids.has(w.id)) ?? editor.map.doors.find((d) => selection.ids.has(d.id)) ?? null;
  const snap = (point: Point, ignoreId?: string) => snapWallPoint(point, editor.map, REACH * px(), snapToGrid, ignoreId);
  const pickAt = (point: Point) => wallOrDoorAt(editor.map, point, REACH * px());

  function handleAt(point: Point) {
    const item = selected();
    if (!item) return null;
    const index = handlePoints(item).findIndex((p) => distance(p, point) <= REACH * px());
    return index === -1 ? null : { item, index };
  }

  function draw() {
    lines.clear();
    const width = LINE_WIDTH * px();
    const current = selected();
    for (const wall of editor.map.walls) {
      lines.poly(wall.points.flatMap((p) => [p.x, p.y]), false);
      lines.stroke({ color: wall === current ? ACCENT : WALL_COLOR, width, join: "round", cap: "round" });
    }
    for (const door of editor.map.doors) {
      traceDoor(lines, door, editor.map.cellSize);
      // An open door is faint, since sight passes through it.
      const color = door === current ? ACCENT : DOOR_COLOR;
      lines.stroke({ color, width: width * 1.6, alpha: door.open ? 0.45 : 1, cap: "round" });
    }
    if (draft && cursor) {
      lines.poly([...draft, cursor].flatMap((p) => [p.x, p.y]), false);
      lines.stroke({ color: WALL_COLOR, width, alpha: 0.7, join: "round", cap: "round" });
    }
    const size = HANDLE_SIZE * px();
    const handles = current ? handlePoints(current) : draft ? draft.slice(0, 1) : [];
    for (const at of handles) lines.rect(at.x - size / 2, at.y - size / 2, size, size);
    lines.fill(0xffffff).stroke({ color: ACCENT, width: 1, pixelLine: true });
  }

  function finishWall(points: Point[]) {
    draft = null;
    const cleaned = cleanWallPoints(points);
    if (cleaned.length < 2) return draw();
    const wall = { id: newId(), points: cleaned, blocksLight: settings.blocksLight };
    editor.run(addWalls([wall]));
    selection.set([wall.id]);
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
    if (doubleClick) return finishWall(draft);
    if (draft.length > 2 && distance(point, draft[0]) <= REACH * px()) return finishWall([...draft, draft[0]]);
    draft.push(snap(point));
    draw();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!draft || event.target instanceof HTMLInputElement) return;
    if (event.key === "Enter") finishWall(draft);
    else if (event.key === "Escape") {
      draft = null;
      draw();
    }
  }

  function preview(item: Wall | Door, changes: Partial<Wall> | Partial<Door>) {
    editor.preview(
      isDoor(item)
        ? updateDoors(new Map([[item.id, changes as Partial<Door>]]))
        : updateWalls(new Map([[item.id, changes as Partial<Wall>]])),
    );
  }

  return {
    attach(canvas) {
      context = canvas;
      context.overlay.addChild(lines);
      window.addEventListener("keydown", onKeyDown);
      unsubscribe = [
        editor.subscribe(() => {
          selection.retain(new Set([...editor.map.walls, ...editor.map.doors].map((w) => w.id)));
          draw();
        }),
        selection.subscribe(draw),
      ];
    },
    detach() {
      this.up();
      window.removeEventListener("keydown", onKeyDown);
      for (const stop of unsubscribe) stop();
      lines.destroy();
    },
    down(point) {
      if (draft) return addPoint(point);
      const handle = handleAt(point);
      if (handle) {
        gesture = { kind: "handle", index: handle.index, original: structuredClone(handle.item) };
        return;
      }
      const hit = pickAt(point);
      // Doors are drawn over walls, so in door drawing a press on a wall starts a door instead of moving the wall.
      if (hit && !(settings.drawing === "door" && hit.kind === "wall")) {
        selection.set([hit.id]);
        gesture = { kind: "move", from: point, original: structuredClone(selected()!) };
        return;
      }
      selection.set([]);
      if (settings.drawing === "wall") return addPoint(point);
      const from = snap(point);
      const { blocksLight } = settings;
      const ends = { x1: from.x, y1: from.y, x2: from.x, y2: from.y };
      const door = { id: newId(), ...ends, open: false, blocksLight, secret: false, locked: false };
      gesture = { kind: "door", from, door, under: hit };
    },
    move(point) {
      cursor = draft ? snap(point) : null;
      if (draft) return draw();
      if (!gesture) {
        context.setCursor(handleAt(point) ? "pointer" : pickAt(point) ? "move" : "crosshair");
        return;
      }
      switch (gesture.kind) {
        case "door": {
          const to = snap(point);
          gesture.door = { ...gesture.door, x2: to.x, y2: to.y };
          editor.preview(addDoors([gesture.door]));
          break;
        }
        case "handle":
          preview(gesture.original, movePoint(gesture.original, gesture.index, snap(point, gesture.original.id)));
          break;
        case "move": {
          // Snapping the offset keeps a wall drawn on grid corners on them.
          const cell = snapToGrid ? editor.map.cellSize : 1;
          const dx = Math.round((point.x - gesture.from.x) / cell) * cell;
          const dy = Math.round((point.y - gesture.from.y) / cell) * cell;
          preview(gesture.original, shifted(gesture.original, dx, dy));
        }
      }
    },
    up() {
      const finished = gesture;
      gesture = null;
      if (finished?.kind !== "door") return editor.commitPreview();
      // A click places no door, since a door needs two ends; it selects the wall under it instead.
      if (distance(finished.from, doorEnds(finished.door)[1]) < REACH * px()) {
        editor.cancelPreview();
        if (finished.under) selection.set([finished.under.id]);
        return;
      }
      editor.commitPreview();
      selection.set([finished.door.id]);
    },
    leave() {
      cursor = null;
      draw();
    },
    viewChanged: draw,
  };
}
