import { ArtPick } from "$lib/assets/artPick.svelte";
import type { AssetKind } from "$lib/assets/library";
import type { PickedAsset } from "$lib/assets/pick";
import type { Brush } from "$lib/brush/brush";
import type { CanvasTool } from "$lib/canvas/tool";
import { Selection } from "$lib/edit/selection";
import { createFloorTool, type FloorSettings } from "$lib/floors/floorTool";
import { removeDoors, removeWalls, setStructures } from "$lib/map/commands";
import { newId, structureLayer, type Structure } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import type { ShapeKind } from "$lib/shapes/shapes";
import type { WallSettings } from "$lib/walls/walls";
import { createWallTool } from "$lib/walls/wallTool";
import { StructureSelection } from "./structureSelection";
import { joinRooms, longest, midpoint, openingAt } from "./structures";
import {
  createCalloutTool,
  createOpeningTool,
  createRoomTool,
  createSelectTool,
  type DoorQuestion,
  type JoinQuestion,
} from "./structureTools";

// Floor paints floor layers and sight walls draws the map's free-standing walls and doors; the rest work on structures.
export type StructureTool = "select" | "room" | "door" | "window" | "floor" | "walls";

// The art the asset browser offers while building, as tabs.
export const artKinds: { kind: AssetKind; label: string }[] = [
  { kind: "patterns", label: "Floors" },
  { kind: "walls", label: "Walls" },
  { kind: "doors", label: "Doors" },
  { kind: "windows", label: "Windows" },
];

export class StructureMode {
  tool = $state<StructureTool>("room");
  // The art tab the asset browser shows.
  browsing = $state<AssetKind>("patterns");
  shape = $state<ShapeKind>("rectangle");
  floorSettings = $state<FloorSettings>({ drawing: "brush", erase: false });
  wallSettings = $state<WallSettings>({ drawing: "wall", blocksLight: true });
  question = $state.raw<JoinQuestion | null>(null);
  doorQuestion = $state.raw<DoorQuestion | null>(null);
  readonly floor = new ArtPick();
  readonly wall = new ArtPick();
  readonly door = new ArtPick();
  readonly window = new ArtPick();
  readonly selection = new StructureSelection();
  readonly wallSelection = new Selection();

  constructor(private editor: Editor) {}

  get layerKind() {
    if (this.tool === "walls") return null;
    return this.tool === "floor" ? "floor" : "structure";
  }

  // The door and window tools want their own art; every other tool starts on floors.
  use(tool: StructureTool) {
    this.tool = tool;
    this.browsing = tool === "door" ? "doors" : tool === "window" ? "windows" : "patterns";
  }

  // Esc backs out one step: an open question, then the sight wall or structure picked.
  escape() {
    if (this.question) this.answer(null);
    else if (this.doorQuestion) this.answerDoor(false);
    else if (this.tool === "walls") this.wallSelection.set([]);
    else this.selection.set(null);
  }

  art(kind: AssetKind) {
    if (kind === "walls") return this.wall;
    if (kind === "windows") return this.window;
    return kind === "doors" ? this.door : this.floor;
  }

  // Sight walls belong to the map, so they are the one tool that works with no layer.
  createTool(layerId: string | null, brush: Brush, snapToGrid: boolean, cellSize: number, scale: number): CanvasTool | null {
    const { editor, selection } = this;
    if (this.tool === "walls") return createWallTool(editor, this.wallSelection, this.wallSettings, snapToGrid);
    if (!layerId) return null;
    if (this.question) return createCalloutTool(this.question.edges, null);
    if (this.doorQuestion) return createCalloutTool([this.doorQuestion.wall], this.doorQuestion.door);
    const door = this.door.look(cellSize, scale);
    const doorSpan = this.door.span(cellSize, scale);
    const window = this.window.look(cellSize, scale);
    switch (this.tool) {
      case "floor":
        return createFloorTool(editor, layerId, brush, this.floorSettings, this.floor.look(cellSize, scale), snapToGrid);
      case "room": {
        const floor = this.floor.look(cellSize, scale);
        const looks = { floor, wall: this.wall.look(cellSize, scale), door, window, doorSpan };
        return createRoomTool(editor, layerId, this.shape, snapToGrid, looks, selection, (q) => (this.question = q));
      }
      case "door":
        return createOpeningTool(editor, layerId, selection, "door", door, doorSpan);
      case "window":
        return createOpeningTool(editor, layerId, selection, "window", window, this.window.span(cellSize, scale));
      case "select":
        return createSelectTool(editor, layerId, selection, door, doorSpan, (q) => (this.doorQuestion = q));
    }
  }

  // Joining either way makes one structure; a door goes in the middle of the longest wall the rooms share.
  answer(withDoor: boolean | null) {
    const question = this.question;
    this.question = null;
    if (!question || withDoor === null) return;
    const { layerId, room, ids, edges, looks } = question;
    const cellSize = this.editor.map.cellSize;
    const shared = longest(edges);
    const opening = withDoor ? openingAt(shared, midpoint(shared), looks.doorSpan ?? cellSize, cellSize) : null;
    const door = opening && { id: newId(), ...opening, open: false };
    const structures = joinRooms(structureLayer(this.editor.map, layerId).structures, ids, room, door).map((s) =>
      s.id === ids[0] && door ? { ...s, door: s.door ?? looks.door } : s,
    );
    this.editor.run(setStructures(layerId, structures));
    this.selection.set({ structureId: ids[0], roomId: room.id, openingId: door?.id ?? null });
  }

  answerDoor(yes: boolean) {
    const question = this.doorQuestion;
    this.doorQuestion = null;
    if (!question || !yes) return;
    const { layerId, structureId, door, look } = question;
    const add = (s: Structure) => (s.id === structureId ? { ...s, door: s.door ?? look, doors: [...s.doors, door] } : s);
    this.editor.run(setStructures(layerId, structureLayer(this.editor.map, layerId).structures.map(add)));
    this.selection.set({ structureId, roomId: null, openingId: door.id });
  }

  // A pick sets what the next room or structure gets, and changes whatever is selected that it applies to: a picked
  // room's floor, or the picked structure's wall or door art.
  async choose(kind: AssetKind, asset: PickedAsset, layerId: string | null, cellSize: number, scale: number) {
    const art = this.art(kind);
    await art.pick(asset);
    const look = art.look(cellSize, scale);
    const picked = this.selection.picked;
    const layer = this.editor.map.layers.find((l) => l.id === layerId);
    if (!look || !picked || layer?.kind !== "structure") return;
    const change = (s: Structure): Structure => {
      if (kind === "walls") return { ...s, wall: look };
      if (kind === "doors") return { ...s, door: look };
      if (kind === "windows") return { ...s, window: look };
      return { ...s, rooms: s.rooms.map((r) => (r.id === picked.roomId ? { ...r, floor: look } : r)) };
    };
    if (kind === "patterns" && !picked.roomId) return;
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
      return picked.roomId && rooms.length > 0 ? [{ ...s, rooms }] : [];
    };
    this.editor.run(setStructures(layerId, structures.flatMap((s) => (s.id === picked.structureId ? change(s) : [s]))));
    this.selection.set(picked.openingId || picked.roomId ? { structureId: picked.structureId, roomId: null, openingId: null } : null);
  }
}
