import type { AssetKind } from "$lib/assets/library";
import type { Point } from "$lib/canvas/viewport";
import type { EditableLayer } from "$lib/edit/editable";
import { offsetBy, pointMap } from "$lib/edit/transform";
import { setStructures } from "$lib/map/commands";
import { newId, structureLayer, type Room, type Structure } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { shapeCenter, shapeRings, transformShape, withinMap } from "$lib/shapes/shapes";
import type { MenuEntry } from "$lib/ui/menu";
import type { Segment } from "$lib/walls/walls";
import { cornerHandles, handlesFor } from "./roomHandles";
import { freeShape, midpoint, openingUnder, reshapeRooms, roomAt, slideOpening, withRooms } from "./structures";
import { REACH } from "./structureTools";

const openingsOf = (s: Structure) => [...s.doors, ...s.windows];
const centerOf = (rooms: Room[]) => shapeCenter(rooms.flatMap((r) => r.shape));

function shifted<T extends Segment>(opening: T, { x, y }: Point): T {
  return { ...opening, id: newId(), x1: opening.x1 + x, y1: opening.y1 + y, x2: opening.x2 + x, y2: opening.y2 + y };
}

// Rooms, doors and windows are the items, all under ids of their own. A door or window moves only along its wall, and
// one in the wall of a room that moves goes along with the room. Art is changed through pickArt, which opens the art
// picker for what is selected.
export function structureEditable(editor: Editor, layerId: string, pickArt: (kind: AssetKind) => void): EditableLayer {
  const structures = () => structureLayer(editor.map, layerId).structures;
  const rooms = (ids: string[]) => structures().flatMap((s) => s.rooms.filter((r) => ids.includes(r.id)));

  return {
    kind: "structure",
    ids: () => structures().flatMap((s) => [...s.rooms, ...openingsOf(s)].map((item) => item.id)),
    itemAt(point, canvas) {
      const opening = openingUnder(structures(), point, REACH / canvas.zoom());
      return opening?.opening.id ?? roomAt(structures(), point)?.room.id ?? null;
    },
    outline(id) {
      for (const structure of structures()) {
        const room = structure.rooms.find((r) => r.id === id);
        if (room) return shapeRings(room.shape);
        const opening = openingsOf(structure).find((o) => o.id === id);
        if (opening) return [[{ x: opening.x1, y: opening.y1 }, { x: opening.x2, y: opening.y2 }]];
      }
      return [];
    },
    // One room stretches from any side when it is a rectangle; several only scale evenly, like a round room.
    stretchHandles(ids) {
      const picked = rooms(ids);
      if (picked.length === 0) return [];
      return picked.length === 1 ? handlesFor(picked[0].shape) : cornerHandles;
    },
    grab(ids) {
      const before = structures();
      const roomIds = rooms(ids).map((r) => r.id);
      const openings = before.flatMap(openingsOf).filter((o) => ids.includes(o.id));
      const xs = [...rooms(ids).flatMap((r) => r.shape.flat(2).map(([x]) => x)), ...openings.flatMap((o) => [o.x1, o.x2])];
      const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
      return (change) => {
        const reshape = pointMap(change, middle);
        if (roomIds.length > 0) {
          const after = reshapeRooms(before, roomIds, reshape, editor.map);
          return after && { command: setStructures(layerId, after), ids };
        }
        const slid = before.map((structure) =>
          openingsOf(structure)
            .filter((o) => ids.includes(o.id))
            .reduce((s, o) => slideOpening(s, o.id, reshape(midpoint(o)), editor.map.cellSize), structure),
        );
        return { command: setStructures(layerId, slid), ids };
      };
    },
    // A structure goes with its last room.
    remove(ids) {
      const kept = <T extends { id: string }>(items: T[]) => items.filter((item) => !ids.includes(item.id));
      const left = structures().flatMap((s) => {
        const rest = kept(s.rooms);
        return rest.length > 0 ? [withRooms({ ...s, doors: kept(s.doors), windows: kept(s.windows) }, rest)] : [];
      });
      return setStructures(layerId, left);
    },
    // Each structure's picked rooms copy as a structure of their own, with its art and the doors and windows in their walls.
    copy(ids) {
      const items = structures().flatMap((s) => {
        const picked = s.rooms.filter((r) => ids.includes(r.id));
        return picked.length > 0 ? [withRooms({ ...s, rooms: picked }, picked)] : [];
      });
      return { kind: "structure", items, center: centerOf(items.flatMap((s) => s.rooms)) };
    },
    // Pasted rooms give way to the rooms already on the layer, and stand apart from them rather than joining them.
    paste(copied, offset) {
      const shift = offsetBy(offset);
      const current = structures();
      const pasted = (copied.items as Structure[]).flatMap((s) => {
        const placed = s.rooms.flatMap((room) => {
          const shape = freeShape(current, withinMap(transformShape(room.shape, shift), editor.map));
          return shape.length > 0 ? [{ ...room, id: newId(), shape }] : [];
        });
        if (placed.length === 0) return [];
        const doors = s.doors.map((d) => shifted(d, offset));
        const windows = s.windows.map((w) => shifted(w, offset));
        return [withRooms({ ...s, id: newId(), doors, windows }, placed)];
      });
      return { command: setStructures(layerId, [...current, ...pasted]), ids: pasted.flatMap((s) => s.rooms.map((r) => r.id)) };
    },
    menu(ids) {
      const doors = structures().flatMap((s) => s.doors.filter((d) => ids.includes(d.id)));
      const windows = structures().flatMap((s) => s.windows.filter((w) => ids.includes(w.id)));
      const art: MenuEntry[] = [
        ...(rooms(ids).length > 0 ? [{ label: "Change Floor…", action: () => pickArt("patterns") }] : []),
        { label: "Change Walls…", action: () => pickArt("walls") },
        ...(doors.length > 0 ? [{ label: "Change Door Art…", action: () => pickArt("doors") }] : []),
        ...(windows.length > 0 ? [{ label: "Change Window Art…", action: () => pickArt("windows") }] : []),
      ];
      if (doors.length === 0) return art;
      const open = doors.every((d) => d.open);
      const toggle = () =>
        editor.run(
          setStructures(
            layerId,
            structures().map((s) => ({
              ...s,
              doors: s.doors.map((d) => (ids.includes(d.id) ? { ...d, open: !open, locked: false } : d)),
            })),
          ),
        );
      return [...art, "separator", { label: open ? "Close Door" : "Open Door", action: toggle }];
    },
  };
}
