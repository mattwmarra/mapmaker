import { describe, expect, it } from "vitest";
import type { AssetKind } from "$lib/assets/library";
import type { CanvasContext } from "$lib/canvas/tool";
import { createMap, createStructureLayer, structureLayer, type Structure } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { rectangleShape, shapeBounds } from "$lib/shapes/shapes";
import { structureEditable } from "./structureEditable";
import { createRoom, createStructure } from "./structures";

const canvas = { zoom: () => 1 } as CanvasContext;

const box = (x: number, y: number, width: number, height: number) =>
  rectangleShape({ x, y }, { x: x + width, y: y + height });

// A 200 pixel square room with a door in its east wall, on a map of 100 pixel squares.
function built(...more: Structure[]) {
  const room = createRoom(box(0, 0, 200, 200), null);
  const door = { id: "door", x1: 200, y1: 0, x2: 200, y2: 100, open: false, secret: false, locked: false };
  const structure = { ...createStructure(room, null, null, null), doors: [door] };
  const map = createMap("Keep", 20, 20, 100);
  const layer = createStructureLayer("Structures");
  layer.structures = [structure, ...more];
  map.layers.push(layer);
  const editor = new Editor(map);
  const structures = () => structureLayer(editor.map, layer.id).structures;
  const picked: AssetKind[] = [];
  const rooms = structureEditable(editor, layer.id, (kind) => picked.push(kind));
  return { editor, rooms, roomId: room.id, structures, picked };
}

describe("structureEditable", () => {
  it("offers the floor and walls of a room, and opens the picker for the one chosen", () => {
    const { rooms, roomId, picked } = built();
    const entries = rooms.menu!([roomId]).filter((e) => e !== "separator");

    expect(entries.map((e) => e.label)).toEqual(["Change Floor…", "Change Walls…"]);
    entries[0].action();
    expect(picked).toEqual(["patterns"]);
  });

  it("offers a door's art and opening along with the walls", () => {
    const { rooms } = built();
    const labels = rooms.menu!(["door"]).map((e) => (e === "separator" ? e : e.label));

    expect(labels).toEqual(["Change Walls…", "Change Door Art…", "separator", "Open Door"]);
  });

  it("picks a door before the room whose wall it sits in", () => {
    const { rooms, roomId } = built();

    expect(rooms.itemAt({ x: 200, y: 50 }, canvas)).toBe("door");
    expect(rooms.itemAt({ x: 100, y: 150 }, canvas)).toBe(roomId);
  });

  it("carries a moved room's door with it", () => {
    const { editor, rooms, roomId, structures } = built();

    editor.run(rooms.grab([roomId])({ kind: "move", offset: { x: 300, y: 0 } })!.command);

    expect(shapeBounds(structures()[0].rooms[0].shape).minX).toBe(300);
    expect(structures()[0].doors[0]).toMatchObject({ x1: 500, x2: 500 });
  });

  it("stretches one rectangular room from its sides as well as its corners", () => {
    const { rooms, roomId } = built();

    expect(rooms.stretchHandles!([roomId])).toHaveLength(8);
    expect(rooms.stretchHandles!(["door"])).toEqual([]);
  });

  it("refuses a move that leaves the room no space", () => {
    const blocker = createStructure(createRoom(box(400, 0, 200, 200), null), null, null, null);
    const { rooms, roomId } = built(blocker);

    expect(rooms.grab([roomId])({ kind: "move", offset: { x: 400, y: 0 } })).toBeNull();
  });

  it("slides a door along its wall", () => {
    const { editor, rooms, structures } = built();

    editor.run(rooms.grab(["door"])({ kind: "move", offset: { x: 0, y: 100 } })!.command);

    expect(structures()[0].doors[0]).toMatchObject({ x1: 200, y1: 100, x2: 200, y2: 200 });
  });

  it("removes a structure along with its last room", () => {
    const { editor, rooms, roomId, structures } = built();

    editor.run(rooms.remove([roomId]));

    expect(structures()).toEqual([]);
  });

  it("pastes a room as a structure of its own, with its door and new ids", () => {
    const { editor, rooms, roomId, structures } = built();

    const pasted = rooms.paste(rooms.copy([roomId]), { x: 600, y: 0 });
    editor.run(pasted.command);

    expect(structures()).toHaveLength(2);
    expect(pasted.ids).toEqual([structures()[1].rooms[0].id]);
    expect(pasted.ids[0]).not.toBe(roomId);
    expect(structures()[1].doors[0]).toMatchObject({ x1: 800, x2: 800 });
  });
});
