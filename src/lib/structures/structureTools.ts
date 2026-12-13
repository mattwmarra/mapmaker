import { Graphics } from "pixi.js";
import { withinMap } from "$lib/floors/paint";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { setStructures } from "$lib/map/commands";
import { structureLayer, type Look, type Room, type Structure, type StructureDoor } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { createShapeTool } from "$lib/shapes/shapeTool";
import type { ShapeKind } from "$lib/shapes/shapes";
import type { Segment } from "$lib/walls/walls";
import type { StructureSelection } from "./structureSelection";
import {
  createRoom,
  createStructure,
  doorAt,
  doorUnder,
  freeShape,
  roomAt,
  sharedWallAt,
  touching,
  wallAt,
  wallLines,
} from "./structures";

const ACCENT = 0xd9a441;
// Screen pixels, converted to map pixels at draw time so outlines stay the same size at any zoom.
const LINE_WIDTH = 2;
const REACH = 10;

// What a new room gets, and the structure it starts if it touches none.
export interface RoomLooks {
  floor: Look | null;
  wall: Look | null;
  door: Look | null;
  // How long a door is along its wall: the door art's width, or null for a square.
  doorSpan: number | null;
}

// A room drawn against existing structures, waiting on whether to put a door in the wall they share.
export interface JoinQuestion {
  layerId: string;
  room: Room;
  ids: string[];
  edges: Segment[];
  looks: RoomLooks;
}

// A door clicked into a wall two rooms already share, waiting on a yes.
export interface DoorQuestion {
  layerId: string;
  structureId: string;
  wall: Segment;
  door: StructureDoor;
  look: Look | null;
}

function line(graphics: Graphics, s: Segment) {
  graphics.moveTo(s.x1, s.y1).lineTo(s.x2, s.y2);
}

// The picked structure's walls, with the picked room or door drawn bolder.
function drawPicked(graphics: Graphics, structures: Structure[], selection: StructureSelection, px: number) {
  graphics.clear();
  const picked = selection.picked;
  const structure = picked && structures.find((s) => s.id === picked.structureId);
  if (!picked || !structure) return;
  for (const wall of wallLines(structure)) line(graphics, wall);
  graphics.stroke({ color: ACCENT, width: LINE_WIDTH * px, alpha: 0.6, cap: "round" });
  const room = structure.rooms.find((r) => r.id === picked.roomId);
  for (const ring of room?.shape.flat() ?? []) graphics.poly(ring.flat(), true);
  if (room) graphics.stroke({ color: ACCENT, width: LINE_WIDTH * 2 * px, join: "round" });
  const door = structure.doors.find((d) => d.id === picked.doorId);
  if (door) line(graphics, door);
  if (door) graphics.stroke({ color: ACCENT, width: LINE_WIDTH * 4 * px, cap: "round" });
}

export function createRoomTool(
  editor: Editor,
  layerId: string,
  shape: ShapeKind,
  snapToGrid: boolean,
  looks: RoomLooks,
  selection: StructureSelection,
  onjoin: (question: JoinQuestion) => void,
): CanvasTool {
  return createShapeTool(editor, shape, snapToGrid, (drawn) => {
    const { structures } = structureLayer(editor.map, layerId);
    const free = freeShape(structures, withinMap(drawn, editor.map));
    if (free.length === 0) return;
    const room = createRoom(free, looks.floor);
    const near = touching(structures, free);
    if (near.ids.length > 0) return onjoin({ layerId, room, ...near, looks });
    const structure = createStructure(room, looks.wall, looks.door);
    editor.run(setStructures(layerId, [...structures, structure]));
    selection.set({ structureId: structure.id, roomId: room.id, doorId: null });
  });
}

// Keeps the shared walls lit, and the door if one is already placed, while the question is open. It takes no input,
// so the answer applies to the map as the question saw it.
export function createCalloutTool(edges: Segment[], door: Segment | null): CanvasTool {
  const graphics = new Graphics();
  let context: CanvasContext;
  const draw = () => {
    const width = (LINE_WIDTH * 4) / context.zoom();
    graphics.clear();
    for (const edge of edges) line(graphics, edge);
    graphics.stroke({ color: ACCENT, width, cap: "round" });
    if (door) line(graphics, door);
    if (door) graphics.stroke({ color: 0xffffff, width, cap: "round" });
  };
  return {
    attach(canvas) {
      context = canvas;
      context.overlay.addChild(graphics);
      draw();
    },
    detach: () => graphics.destroy(),
    down() {},
    move() {},
    up() {},
    leave() {},
    viewChanged: draw,
  };
}

// The select and door tools both show the picked structure and redraw when the map or the pick changes.
function pickingTool(
  editor: Editor,
  layerId: string,
  selection: StructureSelection,
  handlers: (tool: { graphics: Graphics; px: () => number; structures: () => Structure[] }) => Partial<CanvasTool>,
): CanvasTool {
  const outline = new Graphics();
  const graphics = new Graphics();
  let context: CanvasContext;
  let unsubscribe: (() => void)[] = [];
  const px = () => 1 / context.zoom();
  const structures = () => structureLayer(editor.map, layerId).structures;
  const draw = () => drawPicked(outline, structures(), selection, px());
  const own = handlers({ graphics, px, structures });
  return {
    attach(canvas) {
      context = canvas;
      context.overlay.addChild(outline, graphics);
      unsubscribe = [
        editor.subscribe(() => {
          selection.retain(structures());
          draw();
        }),
        selection.subscribe(draw),
      ];
    },
    detach() {
      for (const stop of unsubscribe) stop();
      outline.destroy();
      graphics.destroy();
    },
    down() {},
    move() {},
    up() {},
    leave() {},
    ...own,
    viewChanged() {
      draw();
      own.viewChanged?.();
    },
  };
}

// Picks rooms and doors, and offers a door in any wall two rooms share that the pointer is over.
export function createSelectTool(
  editor: Editor,
  layerId: string,
  selection: StructureSelection,
  look: Look | null,
  span: number | null,
  onask: (question: DoorQuestion) => void,
): CanvasTool {
  let pointer: Point | null = null;
  return pickingTool(editor, layerId, selection, ({ graphics, px, structures }) => {
    function doorway() {
      if (!pointer || doorUnder(structures(), pointer, REACH * px())) return null;
      const hit = sharedWallAt(structures(), pointer, REACH * px());
      const cellSize = editor.map.cellSize;
      const door = hit && doorAt(hit.wall, pointer, span ?? cellSize, cellSize);
      return hit && door && { ...hit, door };
    }
    function draw() {
      graphics.clear();
      const next = doorway();
      if (!next) return;
      line(graphics, next.wall);
      graphics.stroke({ color: ACCENT, width: LINE_WIDTH * 4 * px(), alpha: 0.7, cap: "round" });
    }
    return {
      down(point: Point) {
        pointer = point;
        const door = doorUnder(structures(), point, REACH * px());
        if (door) return selection.set({ structureId: door.structure.id, roomId: null, doorId: door.door.id });
        const next = doorway();
        if (next) return onask({ layerId, structureId: next.structure.id, wall: next.wall, door: next.door, look });
        const room = roomAt(structures(), point);
        selection.set(room && { structureId: room.structure.id, roomId: room.room.id, doorId: null });
      },
      move(point: Point) {
        pointer = point;
        draw();
      },
      leave() {
        pointer = null;
        draw();
      },
      viewChanged: draw,
    };
  });
}

// A door is as long as its art, or a square without any, and new doors pick up the art when the structure has none.
export function createDoorTool(
  editor: Editor,
  layerId: string,
  selection: StructureSelection,
  look: Look | null,
  span: number | null,
): CanvasTool {
  let pointer: Point | null = null;
  return pickingTool(editor, layerId, selection, ({ graphics, px, structures }) => {
    function placing() {
      if (!pointer || doorUnder(structures(), pointer, REACH * px())) return null;
      const hit = wallAt(structures(), pointer, REACH * px());
      const cellSize = editor.map.cellSize;
      const door = hit && doorAt(hit.wall, pointer, span ?? cellSize, cellSize);
      return hit && door && { structure: hit.structure, door };
    }
    function draw() {
      graphics.clear();
      const next = placing();
      if (!next) return;
      line(graphics, next.door);
      graphics.stroke({ color: ACCENT, width: LINE_WIDTH * 4 * px(), alpha: 0.7, cap: "round" });
    }
    return {
      down(point: Point) {
        pointer = point;
        const existing = doorUnder(structures(), point, REACH * px());
        if (existing) return selection.set({ structureId: existing.structure.id, roomId: null, doorId: existing.door.id });
        const next = placing();
        if (!next) return;
        const { structure, door } = next;
        const changed = { ...structure, door: structure.door ?? look, doors: [...structure.doors, door] };
        editor.run(setStructures(layerId, structures().map((s) => (s === structure ? changed : s))));
        selection.set({ structureId: structure.id, roomId: null, doorId: door.id });
      },
      move(point: Point) {
        pointer = point;
        draw();
      },
      leave() {
        pointer = null;
        draw();
      },
      viewChanged: draw,
    };
  });
}
