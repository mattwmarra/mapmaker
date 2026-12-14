import type { Point } from "$lib/canvas/viewport";
import type { EditableLayer } from "$lib/edit/editable";
import { offsetBy, pointMap, sizeFactor } from "$lib/edit/transform";
import { snapPoint } from "$lib/grid/snap";
import { setPaths } from "$lib/map/commands";
import { newId, pathLayer, type Path } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import type { MenuEntry } from "$lib/ui/menu";
import { pathCovers, pathOutline, spanCount, spanPoint } from "./path";

function centerOf(paths: Path[]): Point {
  const points = paths.flatMap((p) => p.points);
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

// A path moves, scales, turns and flips by its points, and its width scales along with them.
export function pathEditable(editor: Editor, layerId: string): EditableLayer {
  const paths = () => pathLayer(editor.map, layerId).paths;
  const picked = (ids: string[]) => paths().filter((p) => ids.includes(p.id));
  const reshaped = (ids: string[], change: (path: Path) => Path) =>
    setPaths(layerId, paths().map((p) => (ids.includes(p.id) ? change(p) : p)));

  function toggle(ids: string[], label: string, key: "smooth" | "fadeEnds" | "closed" | "blocksLight", disabled = false): MenuEntry {
    const on = picked(ids).every((p) => p[key]);
    return { label, checked: on, disabled, action: () => editor.run(reshaped(ids, (p) => ({ ...p, [key]: !on }))) };
  }

  return {
    kind: "paths",
    ids: () => paths().map((p) => p.id),
    itemAt: (point) => paths().findLast((p) => pathCovers(p, point))?.id ?? null,
    outline: (id) => pathOutline(paths().find((p) => p.id === id)!),
    grab(ids) {
      const before = paths();
      const middle = centerOf(picked(ids)).x;
      return (change) => {
        const reshape = pointMap(change, middle);
        const grow = sizeFactor(change);
        // The art's top runs along a path's left edge, so a flipped path runs the other way to keep the top on the
        // same side, mirroring the art the way a flipped stamp mirrors its image rather than turning it over.
        const flipped = (points: Point[]) => (change.kind === "flip" ? points.toReversed() : points);
        const changed = before.map((p) =>
          ids.includes(p.id) ? { ...p, points: flipped(p.points.map(reshape)), width: p.width * grow } : p,
        );
        return { command: setPaths(layerId, changed), ids };
      };
    },
    // A point snaps the way the path's middle does when drawn, so its edges land on grid lines.
    points(ids) {
      const before = paths();
      const cell = editor.map.cellSize;
      return picked(ids).flatMap((path) => {
        const placed = (to: Point, snap: boolean) => (snap ? snapPoint(to, { width: path.width, height: path.width }, cell) : to);
        const edit = (points: Point[]) => ({
          command: setPaths(layerId, before.map((p) => (p.id === path.id ? { ...p, points } : p))),
          ids,
        });
        const bends = path.points.map((at, i) => ({
          at,
          between: false,
          moveTo: (to: Point, snap: boolean) => edit(path.points.with(i, placed(to, snap))),
        }));
        const betweens = Array.from({ length: spanCount(path) }, (_, span) => ({
          at: spanPoint(path, span, 0.5),
          between: true,
          moveTo: (to: Point, snap: boolean) => edit(path.points.toSpliced(span + 1, 0, placed(to, snap))),
        }));
        return [...bends, ...betweens];
      });
    },
    remove: (ids) => setPaths(layerId, paths().filter((p) => !ids.includes(p.id))),
    copy(ids) {
      const items = picked(ids);
      return { kind: "paths", items, center: centerOf(items) };
    },
    paste(copied, offset) {
      const shift = offsetBy(offset);
      const pasted = (copied.items as Path[]).map((p) => ({ ...p, id: newId(), points: p.points.map(shift) }));
      return { command: setPaths(layerId, [...paths(), ...pasted]), ids: pasted.map((p) => p.id) };
    },
    menu(ids) {
      // Closing a path of two points would run it back over itself.
      const tooShort = picked(ids).some((p) => p.points.length < 3);
      return [
        toggle(ids, "Smooth", "smooth"),
        toggle(ids, "Closed", "closed", tooShort),
        toggle(ids, "Fade Ends", "fadeEnds"),
        toggle(ids, "Blocks Light", "blocksLight"),
      ];
    },
  };
}
