import type { Point } from "$lib/canvas/viewport";
import type { EditableLayer } from "$lib/edit/editable";
import { offsetBy, pointMap, sizeFactor } from "$lib/edit/transform";
import { addLights, removeLights, updateLights, type LightProps } from "$lib/map/commands";
import { lightingLayer, newId, type Light } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { capsuleShape, shapeRings } from "$lib/shapes/shapes";
import { edgeBetweenEnds, edgeLine, edgeSweep } from "./edge";
import { lightAt, lightEnd, lightReach, lightStart, type LightSettings } from "./light";
import { HANDLE_REACH } from "./lightTool";

const ARC_POINTS = 24;

// The ground a light covers, near enough to outline it and box select it.
function lightOutline(light: Light): Point[][] {
  const start = lightStart(light);
  const end = lightEnd(light);
  const reach = lightReach(light);
  const heading = Math.atan2(end.y - start.y, end.x - start.x);
  const along = (from: Point, angle: number, length: number) => ({
    x: from.x + Math.cos(angle) * length,
    y: from.y + Math.sin(angle) * length,
  });
  switch (light.shape) {
    case "circle":
      return shapeRings(capsuleShape(start, start, reach));
    case "line":
      return shapeRings(capsuleShape(start, end, light.width));
    case "cone": {
      const half = (light.spread * Math.PI) / 360;
      const arc = Array.from({ length: ARC_POINTS + 1 }, (_, i) => along(start, heading - half + (i / ARC_POINTS) * 2 * half, reach));
      return [[start, ...arc]];
    }
    case "gradient": {
      const side = heading + Math.PI / 2;
      return [[along(start, side, reach / 2), along(end, side, reach / 2), along(end, side, -reach / 2), along(start, side, -reach / 2)]];
    }
    case "edge": {
      const line = edgeLine(light);
      const sweep = edgeSweep(light);
      return [[...line, ...line.map((p) => ({ x: p.x + sweep.x, y: p.y + sweep.y })).reverse()]];
    }
  }
}

function centerOf(lights: Light[]): Point {
  const xs = lights.flatMap((l) => [l.x1, l.x2]);
  const ys = lights.flatMap((l) => [l.y1, l.y2]);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

// A light moves, scales and turns by its two points, and a line light's width and an edge's length scale along with
// them, as does the edge's line. Reach and spread keep their own handles in Light mode.
export function lightEditable(editor: Editor, layerId: string): EditableLayer {
  const lights = () => lightingLayer(editor.map, layerId).lights;
  const picked = (ids: string[]) => lights().filter((l) => ids.includes(l.id));

  return {
    kind: "lighting",
    ids: () => lights().map((l) => l.id),
    itemAt: (point, canvas) => lightAt(lights(), point, HANDLE_REACH / canvas.zoom())?.id ?? null,
    outline: (id) => lightOutline(lights().find((l) => l.id === id)!),
    grab(ids) {
      // Copies, because previews change the live lights.
      const originals = picked(ids).map((l) => ({ ...l }));
      const middle = centerOf(originals).x;
      return (change) => {
        const reshape = pointMap(change, middle);
        const grow = sizeFactor(change);
        const changes = new Map<string, Partial<LightProps>>(
          originals.map((l) => {
            const start = reshape(lightStart(l));
            const end = reshape(lightEnd(l));
            const points = edgeLine(l).map((p) => {
              const at = reshape(p);
              return { x: at.x - start.x, y: at.y - start.y };
            });
            return [l.id, { x1: start.x, y1: start.y, x2: end.x, y2: end.y, width: l.width * grow, points }];
          }),
        );
        return { command: updateLights(layerId, changes), ids };
      };
    },
    remove: (ids) => removeLights(layerId, ids),
    copy(ids) {
      const items = picked(ids).map((l) => ({ ...l }));
      return { kind: "lighting", items, center: centerOf(items) };
    },
    paste(copied, offset) {
      const shift = offsetBy(offset);
      const pasted = (copied.items as Light[]).map((l) => {
        const start = shift(lightStart(l));
        const end = shift(lightEnd(l));
        return { ...l, id: newId(), stamp: null, x1: start.x, y1: start.y, x2: end.x, y2: end.y };
      });
      return { command: addLights(layerId, pasted), ids: pasted.map((l) => l.id) };
    },
    menu(ids) {
      const global = picked(ids).every((l) => l.global);
      const toggle = () => editor.run(updateLights(layerId, new Map(ids.map((id) => [id, { global: !global }]))));
      return [{ label: "Global", checked: global, action: toggle }];
    },
  };
}

// Previewed while a bar field is dragged and kept once it is let go. A light switched to an edge gets a line to cast
// from.
export function editLight(editor: Editor, layerId: string, light: Light, changes: Partial<LightSettings>, done: boolean) {
  const edging = changes.shape === "edge" && light.points.length === 0;
  const full = edging ? { ...changes, ...edgeBetweenEnds(light) } : changes;
  editor.preview(updateLights(layerId, new Map([[light.id, full]])));
  if (done) editor.commitPreview();
}
