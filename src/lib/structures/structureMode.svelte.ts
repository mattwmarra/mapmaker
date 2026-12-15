import { ArtPick } from "$lib/assets/artPick.svelte";
import type { AssetKind } from "$lib/assets/library";
import type { PickedAsset } from "$lib/assets/pick";
import type { Brush } from "$lib/brush/brush";
import type { CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { Selection } from "$lib/edit/selection";
import { createFloorTool, type FloorSettings } from "$lib/floors/floorTool";
import { removeDoors, removeWalls, setStructures } from "$lib/map/commands";
import { newId, structureLayer, type Look, type Shape, type Structure } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { withinMap, type ShapeKind } from "$lib/shapes/shapes";
import type { MenuEntry } from "$lib/ui/menu";
import type { WallSettings } from "$lib/walls/walls";
import { createWallTool } from "$lib/walls/wallTool";
import { joinRoom, placeRoom, type Join, type JoinQuestion, type RoomLooks } from "./joining";
import { StructureSelection } from "./structureSelection";
import { createStructure, openingNear, openingUnder, roomAt, wallAt, withRooms } from "./structures";
import { createSelectTool } from "./selectTool";
import { createCalloutTool, createOpeningTool, createRoomTool, withOpening } from "./structureTools";

// The door and window art right-click places, with how long each is along its wall.
interface OpeningArt {
  door: Look | null;
  doorSpan: number | null;
  window: Look | null;
  windowSpan: number | null;
}

// Floor paints floor layers and sight walls draws the map's free-standing walls and doors; the rest work on structures.
export type StructureTool = "select" | "room" | "door" | "window" | "floor" | "walls";

export class StructureMode {
  tool = $state<StructureTool>("room");
  // The art tab the asset browser shows.
  browsing = $state<AssetKind>("patterns");
  shape = $state<ShapeKind>("rectangle");
  // In squares.
  corridorWidth = $state(1);
  // Kept for the session, so a run of rooms all join the same way without asking each time.
  whenTouching = $state<Join | "ask">("ask");
  floorSettings = $state<FloorSettings>({ drawing: "brush", erase: false });
  wallSettings = $state<WallSettings>({ drawing: "wall", blocksLight: true });
  question = $state.raw<JoinQuestion | null>(null);
  // Why the last room drawn came out other than asked, such as a wall too short for its door.
  notice = $state<string | null>(null);
  // Art asked for from the right-click menu, which the structure editor opens a picker for.
  picking = $state<AssetKind | null>(null);
  readonly floor = new ArtPick();
  // The Floor tool's own pattern, so painting a grass yard leaves the next room's floor alone.
  readonly ground = new ArtPick();
  readonly wall = new ArtPick();
  readonly door = new ArtPick();
  readonly window = new ArtPick();
  readonly selection = new StructureSelection();
  readonly wallSelection = new Selection();

  // Another map takes what was picked on the old one with it. A question is about the layer as the room was drawn on
  // it, so it goes once that changes, such as with an undo, rather than be answered against rooms it never saw.
  constructor(private editor: Editor) {
    let shown = editor.map;
    editor.subscribe(() => {
      const question = this.question;
      const layer = question && editor.map.layers.find((l) => l.id === question.layerId);
      const stale = question && (layer?.kind !== "structure" || layer.structures !== question.drawnOn);
      if (editor.map !== shown) this.reset();
      else if (stale) this.question = null;
      shown = editor.map;
    });
  }

  get layerKind() {
    if (this.tool === "walls") return null;
    return this.tool === "floor" ? "floor" : "structure";
  }

  // The door and window tools want their own art; every other tool starts on floors.
  use(tool: StructureTool) {
    this.tool = tool;
    this.notice = null;
    this.browsing = tool === "door" ? "doors" : tool === "window" ? "windows" : "patterns";
  }

  private reset() {
    this.question = null;
    this.notice = null;
    this.picking = null;
    this.selection.set(null);
    this.wallSelection.set([]);
  }

  // Esc backs out one step: an open question, which keeps the room behind a solid wall, then the sight wall or
  // structure picked.
  escape() {
    this.notice = null;
    if (this.question) this.answer("wall");
    else if (this.tool === "walls") this.wallSelection.set([]);
    else this.selection.set(null);
  }

  art(kind: AssetKind) {
    if (kind === "walls") return this.wall;
    if (kind === "windows") return this.window;
    if (kind === "doors") return this.door;
    return this.tool === "floor" ? this.ground : this.floor;
  }

  // Sight walls belong to the map, so they are the one tool that works with no layer.
  createTool(layerId: string | null, brush: Brush, snapToGrid: boolean, cellSize: number, scale: number): CanvasTool | null {
    const { editor, selection } = this;
    if (this.tool === "walls") return createWallTool(editor, this.wallSelection, this.wallSettings, snapToGrid);
    if (!layerId) return null;
    if (this.question) return createCalloutTool(this.question.touched.flatMap((t) => t.edges));
    const door = this.door.look(cellSize, scale);
    const doorSpan = this.door.span(cellSize, scale);
    const window = this.window.look(cellSize, scale);
    const art = { door, doorSpan, window, windowSpan: this.window.span(cellSize, scale) };
    const onmenu = (point: Point, reach: number) => this.menu(layerId, point, reach, art);
    switch (this.tool) {
      case "floor":
        return createFloorTool(editor, layerId, brush, this.floorSettings, this.ground.look(cellSize, scale), snapToGrid);
      case "room": {
        const floor = this.floor.look(cellSize, scale);
        const looks = { floor, wall: this.wall.look(cellSize, scale), door, window, doorSpan };
        const onroom = (drawn: Shape) => this.place(layerId, drawn, looks);
        return createRoomTool(editor, this.shape, this.corridorWidth, snapToGrid, onroom, onmenu);
      }
      case "door":
        return createOpeningTool(editor, layerId, selection, "door", door, doorSpan, onmenu);
      case "window":
        return createOpeningTool(editor, layerId, selection, "window", window, art.windowSpan, onmenu);
      case "select":
        return createSelectTool(editor, layerId, selection, snapToGrid, onmenu);
    }
  }

  // A room on its own starts a structure. One touching others joins them the way "When rooms touch" says, asking first
  // if it says to.
  private place(layerId: string, drawn: Shape, looks: RoomLooks) {
    this.notice = null;
    const shape = withinMap(drawn, this.editor.map);
    if (shape.length === 0) return;
    const drawnOn = structureLayer(this.editor.map, layerId).structures;
    const placed = placeRoom(drawnOn, shape, looks.floor);
    if (!placed) {
      this.notice = "Rooms can't overlap. Draw outside the rooms already built, or wholly inside one to split it.";
      return;
    }
    const { structures, room, touched } = placed;
    if (touched.length > 0) {
      const question = { layerId, drawnOn, structures, room, touched, looks };
      if (this.whenTouching === "ask") this.question = question;
      else this.join(question, this.whenTouching);
      return;
    }
    const structure = createStructure(room, looks.wall, looks.door, looks.window);
    this.editor.run(setStructures(layerId, [...structures, structure]));
    this.selection.set({ structureId: structure.id, roomId: room.id, openingId: null });
  }

  // Null cancels, and the room goes unbuilt.
  answer(join: Join | null) {
    const question = this.question;
    this.question = null;
    if (question && join) this.join(question, join);
  }

  private join(question: JoinQuestion, join: Join) {
    const joined = joinRoom(question, join, this.editor.map.cellSize);
    this.editor.run(setStructures(question.layerId, joined.structures));
    this.selection.set(joined.picked);
    if (joined.doorless) this.notice = "A shared wall was too short for a door, so it was left solid.";
  }

  // Offers what fits the door, window, wall or room under the pointer, in that order, picking it first so the editor
  // shows what the entries act on.
  menu(layerId: string, point: Point, reach: number, art: OpeningArt): MenuEntry[] {
    const { editor, selection } = this;
    const { structures } = structureLayer(editor.map, layerId);
    const cellSize = editor.map.cellSize;
    const save = (changed: Structure) =>
      editor.run(setStructures(layerId, structures.map((s) => (s.id === changed.id ? changed : s))));
    const remove = (label: string) => ({ label, shortcutId: "selection.delete", action: () => this.deleteSelected(layerId) });

    const under = openingUnder(structures, point, reach);
    if (under) {
      const { structure, opening } = under;
      selection.set({ structureId: structure.id, roomId: null, openingId: opening.id });
      const door = structure.doors.find((d) => d.id === opening.id);
      if (!door) return [remove("Delete Window")];
      const toggled = { ...door, open: !door.open, locked: false };
      const toggle = () => save({ ...structure, doors: structure.doors.map((d) => (d === door ? toggled : d)) });
      return [{ label: door.open ? "Close Door" : "Open Door", action: toggle }, "separator", remove("Delete Door")];
    }

    if (wallAt(structures, point, reach)) {
      const add = (kind: "door" | "window", look: Look | null, span: number | null) => {
        const hit = openingNear(structures, point, reach, span ?? cellSize, cellSize);
        const place = () => {
          if (!hit) return;
          const id = newId();
          save(withOpening(hit.structure, kind, { id, ...hit.opening }, look));
          selection.set({ structureId: hit.structure.id, roomId: null, openingId: id });
        };
        return { label: kind === "door" ? "Add Door Here" : "Add Window Here", disabled: !hit, action: place };
      };
      return [add("door", art.door, art.doorSpan), add("window", art.window, art.windowSpan)];
    }

    const hit = roomAt(structures, point);
    if (hit) {
      const structureId = hit.structure.id;
      selection.set({ structureId, roomId: hit.room.id, openingId: null });
      const removeStructure = () => {
        selection.set({ structureId, roomId: null, openingId: null });
        this.deleteSelected(layerId);
      };
      return [
        { label: "Change Floor…", action: () => (this.picking = "patterns") },
        remove("Delete Room"),
        "separator",
        { label: "Delete Structure", action: removeStructure },
      ];
    }

    return [
      { label: "Draw Room", action: () => this.use("room") },
      { label: "Deselect", shortcutId: "selection.escape", disabled: !selection.picked, action: () => selection.set(null) },
    ];
  }

  // A pick sets what the next room or structure gets, and changes whatever is selected that it applies to: a picked
  // room's floor, every room's floor when the whole structure is picked, or the picked structure's wall or door art.
  async choose(kind: AssetKind, asset: PickedAsset, layerId: string | null, cellSize: number, scale: number) {
    const art = this.art(kind);
    await art.pick(asset);
    const look = art.look(cellSize, scale);
    const picked = this.selection.picked;
    const layer = this.editor.map.layers.find((l) => l.id === layerId);
    if (!look || !picked || layer?.kind !== "structure") return;
    const floored = (roomId: string) => (picked.roomId ? roomId === picked.roomId : !picked.openingId);
    const change = (s: Structure): Structure => {
      if (kind === "walls") return { ...s, wall: look };
      if (kind === "doors") return { ...s, door: look };
      if (kind === "windows") return { ...s, window: look };
      return { ...s, rooms: s.rooms.map((r) => (floored(r.id) ? { ...r, floor: look } : r)) };
    };
    const structures = layer.structures.map((s) => (s.id === picked.structureId ? change(s) : s));
    this.editor.run(setStructures(layer.id, structures));
  }

  // The picked door or window goes first, then the picked room, then the whole structure, along with any room it was
  // the last of.
  // With sight walls, the one wall or door picked goes.
  deleteSelected(layerId: string | null) {
    const walls = this.wallSelection.ids;
    if (this.tool === "walls" && walls.size > 0) {
      const ids = [...walls];
      const isDoor = this.editor.map.doors.some((d) => walls.has(d.id));
      return this.editor.run(isDoor ? removeDoors(ids) : removeWalls(ids));
    }
    const picked = this.selection.picked;
    if (!picked || !layerId) return;
    const { structures } = structureLayer(this.editor.map, layerId);
    const change = (s: Structure): Structure[] => {
      if (picked.openingId) {
        const kept = (opening: { id: string }) => opening.id !== picked.openingId;
        return [{ ...s, doors: s.doors.filter(kept), windows: s.windows.filter(kept) }];
      }
      const rooms = s.rooms.filter((r) => r.id !== picked.roomId);
      return picked.roomId && rooms.length > 0 ? [withRooms(s, rooms)] : [];
    };
    this.editor.run(setStructures(layerId, structures.flatMap((s) => (s.id === picked.structureId ? change(s) : [s]))));
    this.selection.set(picked.openingId || picked.roomId ? { structureId: picked.structureId, roomId: null, openingId: null } : null);
  }
}
