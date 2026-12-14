import type { CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { setStructures } from "$lib/map/commands";
import type { Structure } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { shapeBounds, shapeContains } from "$lib/shapes/shapes";
import { handlePoint, handlesFor, isRectangle, resizeCursor, resizing, type Handle } from "./roomHandles";
import type { StructureSelection } from "./structureSelection";
import { openingUnder, reshapeRoom, roomAt } from "./structures";
import { ACCENT, pickingTool, REACH, type MenuAt } from "./structureTools";

// Screen pixels.
const HANDLE_SIZE = 8;
// Screen pixels a press has to travel before it moves a room, so a click to pick one leaves it in place.
const DRAG_THRESHOLD = 3;

// A room being moved, or resized by one of its handles, measured from the layer as it was when the drag began.
interface RoomDrag {
  from: Point;
  structures: Structure[];
  structureId: string;
  roomId: string;
  handle: Handle | null;
}

// Picks rooms, doors and windows. Dragging a room moves it, and dragging a handle of the picked room resizes it, each
// drag one undo step.
export function createSelectTool(
  editor: Editor,
  layerId: string,
  selection: StructureSelection,
  snapToGrid: boolean,
  onmenu: MenuAt,
): CanvasTool {
  return pickingTool(editor, layerId, selection, ({ graphics, px, structures, setCursor }) => {
    let drag: RoomDrag | null = null;
    const snap = (n: number) => (snapToGrid ? Math.round(n / editor.map.cellSize) * editor.map.cellSize : n);

    function pickedRoom() {
      const picked = selection.picked;
      const structure = picked && structures().find((s) => s.id === picked.structureId);
      const room = structure?.rooms.find((r) => r.id === picked?.roomId);
      return structure && room ? { structure, room } : null;
    }

    function handleAt(point: Point) {
      const hit = pickedRoom();
      if (!hit) return null;
      const bounds = shapeBounds(hit.room.shape);
      const near = (h: Handle) => Math.hypot(handlePoint(bounds, h).x - point.x, handlePoint(bounds, h).y - point.y);
      const handle = handlesFor(hit.room.shape).find((h) => near(h) <= REACH * px());
      return handle ? { ...hit, handle } : null;
    }

    function draw() {
      graphics.clear();
      const hit = pickedRoom();
      if (!hit) return;
      const bounds = shapeBounds(hit.room.shape);
      const size = HANDLE_SIZE * px();
      for (const handle of handlesFor(hit.room.shape)) {
        const { x, y } = handlePoint(bounds, handle);
        graphics.rect(x - size / 2, y - size / 2, size, size);
      }
      graphics.fill(0xffffff).stroke({ color: ACCENT, width: 1, pixelLine: true });
    }

    function reshape(point: Point) {
      if (!drag || Math.hypot(point.x - drag.from.x, point.y - drag.from.y) < DRAG_THRESHOLD * px()) return null;
      const { structures: before, structureId, roomId, handle } = drag;
      const room = before.find((s) => s.id === structureId)!.rooms.find((r) => r.id === roomId)!;
      const cellSize = editor.map.cellSize;
      if (handle) {
        const bounds = shapeBounds(room.shape);
        const to = { x: snap(point.x), y: snap(point.y) };
        const from = handlePoint(bounds, handle);
        if (to.x === from.x && to.y === from.y) return null;
        const even = !isRectangle(room.shape);
        const resize = resizing(bounds, handle, to, even, snapToGrid ? cellSize : cellSize / 4);
        return reshapeRoom(before, structureId, roomId, resize, editor.map);
      }
      const dx = snap(point.x - drag.from.x);
      const dy = snap(point.y - drag.from.y);
      if (dx === 0 && dy === 0) return null;
      return reshapeRoom(before, structureId, roomId, (p) => ({ x: p.x + dx, y: p.y + dy }), editor.map);
    }

    return {
      down(point: Point) {
        const opening = openingUnder(structures(), point, REACH * px());
        if (opening) {
          return selection.set({ structureId: opening.structure.id, roomId: null, openingId: opening.opening.id });
        }
        const handle = handleAt(point);
        const hit = handle ?? roomAt(structures(), point);
        if (!hit) return selection.set(null);
        selection.set({ structureId: hit.structure.id, roomId: hit.room.id, openingId: null });
        drag = {
          from: point,
          structures: structures(),
          structureId: hit.structure.id,
          roomId: hit.room.id,
          handle: handle?.handle ?? null,
        };
      },
      move(point: Point) {
        if (!drag) {
          const handle = handleAt(point)?.handle;
          const hit = pickedRoom();
          if (handle) return setCursor(resizeCursor(handle));
          return setCursor(hit && shapeContains(hit.room.shape, point) ? "move" : "");
        }
        const reshaped = reshape(point);
        if (reshaped) editor.preview(setStructures(layerId, reshaped));
        else editor.cancelPreview();
      },
      up() {
        drag = null;
        editor.commitPreview();
      },
      menu: (point: Point) => onmenu(point, REACH * px()),
      viewChanged: draw,
    };
  });
}
