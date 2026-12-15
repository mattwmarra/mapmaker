import clipping from "polygon-clipping";
import { newId, type Look, type Room, type Shape, type Structure, type StructureDoor } from "$lib/map/document";
import type { Segment } from "$lib/walls/walls";
import type { Picked } from "./structureSelection";
import {
  createRoom,
  freeShape,
  joinRooms,
  midpoint,
  openingAlong,
  touchedRooms,
  withRooms,
  type Touch,
} from "./structures";

// What a new room gets, and the structure it starts if it touches none.
export interface RoomLooks {
  floor: Look | null;
  wall: Look | null;
  door: Look | null;
  window: Look | null;
  // How long a door is along its wall: the door art's width, or null for a square.
  doorSpan: number | null;
}

// How a new room joins the rooms it touches: through a door into each, behind a solid wall, or opened into them as one
// room with no wall between.
export type Join = "door" | "wall" | "open";

// A room drawn against others, waiting on how to join them. The layer is kept as the room was drawn on it, and as the
// room is built into it, which differs when the room was drawn inside another.
export interface JoinQuestion {
  layerId: string;
  drawnOn: Structure[];
  structures: Structure[];
  room: Room;
  touched: Touch[];
  looks: RoomLooks;
}

// A new room gives way to the rooms already built. One drawn wholly inside a room splits it instead, taking its space
// from that room. Null when there is no space left for it.
export function placeRoom(structures: Structure[], drawn: Shape, floor: Look | null) {
  const free = freeShape(structures, drawn);
  if (free.length > 0) return { structures, room: createRoom(free, floor), touched: touchedRooms(structures, free) };
  const host = structures
    .flatMap((structure) => structure.rooms.map((room) => ({ structure, room })))
    .find(({ room }) => clipping.difference(drawn, room.shape).length === 0);
  const left = host && clipping.difference(host.room.shape, drawn);
  if (!host || !left || left.length === 0) return null;
  const carve = (s: Structure) =>
    s === host.structure ? withRooms(s, s.rooms.map((r) => (r === host.room ? { ...r, shape: left } : r))) : s;
  const carved = structures.map(carve);
  return { structures: carved, room: createRoom(drawn, floor), touched: touchedRooms(carved, drawn) };
}

// In the longest stretch of wall with space for the door, or across the curve the stretches make up.
function doorInto(walls: Segment[], span: number, cellSize: number): StructureDoor | null {
  const length = (s: Segment) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  for (const wall of walls.toSorted((a, b) => length(b) - length(a))) {
    const opening = openingAlong(walls, wall, midpoint(wall), span, cellSize);
    if (opening) return { id: newId(), ...opening, open: false, secret: false, locked: false };
  }
  return null;
}

// The layer with the room joined, what to select afterward, and whether a wall was too short for its door.
export function joinRoom(question: JoinQuestion, join: Join, cellSize: number) {
  const { structures, room, touched, looks } = question;
  const ids = [...new Set(touched.map((t) => t.structure.id))];
  if (join === "open") {
    const merged = { ...touched[0].room, shape: clipping.union(room.shape, ...touched.map((t) => t.room.shape)) };
    const absorbed = new Set(touched.map((t) => t.room.id));
    const rest = structures.map((s) => ({ ...s, rooms: s.rooms.filter((r) => !absorbed.has(r.id)) }));
    const picked: Picked = { structureId: ids[0], roomId: merged.id, openingId: null };
    return { structures: joinRooms(rest, ids, merged, []), picked, doorless: false };
  }
  const wanted = join === "door" ? touched.map((t) => doorInto(t.edges, looks.doorSpan ?? cellSize, cellSize)) : [];
  const doors = wanted.filter((door) => door !== null);
  const joined = joinRooms(structures, ids, room, doors).map((s) =>
    s.id === ids[0] && doors.length > 0 ? { ...s, door: s.door ?? looks.door } : s,
  );
  const picked: Picked = { structureId: ids[0], roomId: room.id, openingId: null };
  return { structures: joined, picked, doorless: doors.length < wanted.length };
}
