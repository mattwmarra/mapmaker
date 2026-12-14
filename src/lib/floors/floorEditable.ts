import clipping from "polygon-clipping";
import type { EditableLayer } from "$lib/edit/editable";
import { offsetBy, pointMap } from "$lib/edit/transform";
import { setFloorAreas } from "$lib/map/commands";
import { floorLayer, type FloorArea } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { shapeCenter, shapeContains, shapeRings, transformShape, withinMap } from "$lib/shapes/shapes";
import { paintFloor } from "./paint";

// A patch is one unbroken stretch of an area, named by the area and which of its polygons it is. Areas never overlap,
// so the name is all it takes to find it again, but a patch that moves or merges comes back under a new one.
const patchId = (areaId: string, index: number) => `${areaId}:${index}`;

// Each patch as an area of its own.
function patches(areas: FloorArea[], ids: string[]): FloorArea[] {
  return areas.flatMap((area) =>
    area.shape.flatMap((polygon, i) => (ids.includes(patchId(area.id, i)) ? [{ ...area, shape: [polygon] }] : [])),
  );
}

function lift(areas: FloorArea[], ids: string[]): FloorArea[] {
  return areas.flatMap((area) => {
    const shape = area.shape.filter((_, i) => !ids.includes(patchId(area.id, i)));
    if (shape.length === area.shape.length) return [area];
    return shape.length > 0 ? [{ ...area, shape }] : [];
  });
}

// Lays the patches down the way painting does, so each replaces the floor under it and joins the area of its own
// texture. The patches that hold them afterwards are what stays selected.
function place(areas: FloorArea[], placed: FloorArea[]) {
  const after = placed.reduce((all, p) => paintFloor(all, p.shape, { asset: p.pattern, scale: p.scale }), areas);
  const ids = after.flatMap((area) =>
    area.shape.flatMap((polygon, i) => {
      const covers = placed.some(
        (p) => p.pattern === area.pattern && p.scale === area.scale && clipping.intersection([polygon], p.shape).length > 0,
      );
      return covers ? [patchId(area.id, i)] : [];
    }),
  );
  return { areas: after, ids };
}

const centerOf = (areas: FloorArea[]) => shapeCenter(areas.flatMap((a) => a.shape));

export function floorEditable(editor: Editor, layerId: string): EditableLayer {
  const areas = () => floorLayer(editor.map, layerId).areas;

  function laid(onto: FloorArea[], moved: FloorArea[]) {
    const { areas: after, ids } = place(onto, moved);
    return { command: setFloorAreas(layerId, after), ids };
  }

  return {
    kind: "floor",
    ids: () => areas().flatMap((area) => area.shape.map((_, i) => patchId(area.id, i))),
    itemAt(point) {
      for (const area of areas()) {
        const index = area.shape.findIndex((polygon) => shapeContains([polygon], point));
        if (index !== -1) return patchId(area.id, index);
      }
      return null;
    },
    outline: (id) => shapeRings(patches(areas(), [id])[0].shape),
    grab(ids) {
      const moving = patches(areas(), ids);
      const rest = lift(areas(), ids);
      const middle = centerOf(moving).x;
      return (change) => {
        const reshape = pointMap(change, middle);
        return laid(rest, moving.map((p) => ({ ...p, shape: withinMap(transformShape(p.shape, reshape), editor.map) })));
      };
    },
    remove: (ids) => setFloorAreas(layerId, lift(areas(), ids)),
    copy(ids) {
      const items = patches(areas(), ids);
      return { kind: "floor", items, center: centerOf(items) };
    },
    paste(copied, offset) {
      const shift = offsetBy(offset);
      const moved = (copied.items as FloorArea[]).map((p) => ({ ...p, shape: withinMap(transformShape(p.shape, shift), editor.map) }));
      return laid(areas(), moved);
    },
  };
}
