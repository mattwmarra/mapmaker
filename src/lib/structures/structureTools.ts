import { Graphics } from "pixi.js";
import { withinMap } from "$lib/floors/paint";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { setStructures } from "$lib/map/commands";
import {
  newId,
  structureLayer,
  type Look,
  type Room,
  type Structure,
  type StructureDoor,
  type StructureWindow,
} from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { createShapeTool } from "$lib/shapes/shapeTool";
import type { ShapeKind } from "$lib/shapes/shapes";
import type { MenuEntry } from "$lib/ui/menu";
import type { Segment } from "$lib/walls/walls";
import type { StructureSelection } from "./structureSelection";
import {
  createRoom,
  createStructure,
  freeShape,
  openingAt,
  openingUnder,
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
  window: Look | null;
  // How long a door is along its wall: the door art's width, or null for a square.
  doorSpan: number | null;
}

// Doors and windows are placed the same way, into a wall, sized from their art.
export type OpeningKind = "door" | "window";

// What right-clicking offers at a point, given how near a wall or opening has to be.
type MenuAt = (point: Point, reach: number) => MenuEntry[];

// The first door or window of its kind in a structure sets the structure's art for it.
export function withOpening(structure: Structure, kind: OpeningKind, opening: StructureWindow, look: Look | null): Structure {
  return kind === "door"
    ? { ...structure, door: structure.door ?? look, doors: [...structure.doors, { ...opening, open: false }] }
    : { ...structure, window: structure.window ?? look, windows: [...structure.windows, opening] };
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

// The picked structure's walls, with the picked room, door or window drawn bolder.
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
  const opening = [...structure.doors, ...structure.windows].find((o) => o.id === picked.openingId);
  if (opening) line(graphics, opening);
  if (opening) graphics.stroke({ color: ACCENT, width: LINE_WIDTH * 4 * px, cap: "round" });
}

export function createRoomTool(
  editor: Editor,
  layerId: string,
  shape: ShapeKind,
  snapToGrid: boolean,
  looks: RoomLooks,
  selection: StructureSelection,
  onjoin: (question: JoinQuestion) => void,
  onmenu: MenuAt,
): CanvasTool {
  let zoom = () => 1;
  const tool = createShapeTool(editor, shape, snapToGrid, (drawn) => {
    const { structures } = structureLayer(editor.map, layerId);
    const free = freeShape(structures, withinMap(drawn, editor.map));
    if (free.length === 0) return;
    const room = createRoom(free, looks.floor);
    const near = touching(structures, free);
    if (near.ids.length > 0) return onjoin({ layerId, room, ...near, looks });
    const structure = createStructure(room, looks.wall, looks.door, looks.window);
    editor.run(setStructures(layerId, [...structures, structure]));
    selection.set({ structureId: structure.id, roomId: room.id, openingId: null });
  });
  return {
    ...tool,
    attach(canvas) {
      zoom = canvas.zoom;
      tool.attach(canvas);
    },
    menu: (point) => onmenu(point, REACH / zoom()),
  };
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

// The select, door and window tools all show the picked structure and redraw when the map or the pick changes.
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

// Picks rooms, doors and windows, and offers a door in any wall two rooms share that the pointer is over.
export function createSelectTool(
  editor: Editor,
  layerId: string,
  selection: StructureSelection,
  look: Look | null,
  span: number | null,
  onask: (question: DoorQuestion) => void,
  onmenu: MenuAt,
): CanvasTool {
  let pointer: Point | null = null;
  return pickingTool(editor, layerId, selection, ({ graphics, px, structures }) => {
    function doorway() {
      if (!pointer || openingUnder(structures(), pointer, REACH * px())) return null;
      const hit = sharedWallAt(structures(), pointer, REACH * px());
      const cellSize = editor.map.cellSize;
      const opening = hit && openingAt(hit.wall, pointer, span ?? cellSize, cellSize);
      return hit && opening && { ...hit, door: { id: newId(), ...opening, open: false } };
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
        const hit = openingUnder(structures(), point, REACH * px());
        if (hit) return selection.set({ structureId: hit.structure.id, roomId: null, openingId: hit.opening.id });
        const next = doorway();
        if (next) return onask({ layerId, structureId: next.structure.id, wall: next.wall, door: next.door, look });
        const room = roomAt(structures(), point);
        selection.set(room && { structureId: room.structure.id, roomId: room.room.id, openingId: null });
      },
      menu: (point: Point) => onmenu(point, REACH * px()),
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

// A door or window is as long as its art, or a square without any, and the first one of its kind in a structure sets
// the structure's art for it.
export function createOpeningTool(
  editor: Editor,
  layerId: string,
  selection: StructureSelection,
  kind: OpeningKind,
  look: Look | null,
  span: number | null,
  onmenu: MenuAt,
): CanvasTool {
  let pointer: Point | null = null;
  return pickingTool(editor, layerId, selection, ({ graphics, px, structures }) => {
    function placing() {
      if (!pointer || openingUnder(structures(), pointer, REACH * px())) return null;
      const hit = wallAt(structures(), pointer, REACH * px());
      const cellSize = editor.map.cellSize;
      const opening = hit && openingAt(hit.wall, pointer, span ?? cellSize, cellSize);
      return hit && opening && { structure: hit.structure, opening };
    }
    function draw() {
      graphics.clear();
      const next = placing();
      if (!next) return;
      line(graphics, next.opening);
      graphics.stroke({ color: ACCENT, width: LINE_WIDTH * 4 * px(), alpha: 0.7, cap: "round" });
    }
    return {
      down(point: Point) {
        pointer = point;
        const hit = openingUnder(structures(), point, REACH * px());
        if (hit) return selection.set({ structureId: hit.structure.id, roomId: null, openingId: hit.opening.id });
        const next = placing();
        if (!next) return;
        const { structure, opening } = next;
        const id = newId();
        const changed = withOpening(structure, kind, { id, ...opening }, look);
        editor.run(setStructures(layerId, structures().map((s) => (s === structure ? changed : s))));
        selection.set({ structureId: structure.id, roomId: null, openingId: id });
      },
      menu: (point: Point) => onmenu(point, REACH * px()),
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
