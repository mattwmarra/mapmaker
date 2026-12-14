import { describe, expect, it } from "vitest";
import type { CanvasContext } from "$lib/canvas/tool";
import { createMap, createPathLayer, pathLayer, type Path } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import type { MenuEntry, MenuItem } from "$lib/ui/menu";
import { pathEditable } from "./pathEditable";

const canvas = { zoom: () => 1 } as CanvasContext;

const entry = (entries: MenuEntry[], label: string) =>
  entries.find((e): e is MenuItem => e !== "separator" && e.label === label)!;

function path(id: string, points: [number, number][]): Path {
  return { id, asset: "road.png", points: points.map(([x, y]) => ({ x, y })), width: 20, smooth: false, closed: false, fadeEnds: false };
}

// A path layer on a map of 100 pixel squares, holding the paths given, bottom first.
function laid(...paths: Path[]) {
  const map = createMap("Crossroads", 10, 10, 100);
  const layer = createPathLayer("Roads");
  layer.paths = paths;
  map.layers.push(layer);
  const editor = new Editor(map);
  const pathsNow = () => pathLayer(editor.map, layer.id).paths;
  return { editor, roads: pathEditable(editor, layer.id), paths: pathsNow };
}

describe("pathEditable", () => {
  it("picks the topmost path whose strip is under the point", () => {
    const { roads } = laid(path("road", [[0, 100], [400, 100]]), path("river", [[200, 0], [200, 400]]));

    expect(roads.itemAt({ x: 205, y: 100 }, canvas)).toBe("river");
    expect(roads.itemAt({ x: 50, y: 108 }, canvas)).toBe("road");
    expect(roads.itemAt({ x: 50, y: 150 }, canvas)).toBeNull();
  });

  it("moves a path's points", () => {
    const { editor, roads, paths } = laid(path("road", [[0, 0], [100, 0]]));

    editor.run(roads.grab(["road"])({ kind: "move", offset: { x: 50, y: 20 } })!.command);

    expect(paths()[0].points).toEqual([{ x: 50, y: 20 }, { x: 150, y: 20 }]);
  });

  it("widens a path as it scales it", () => {
    const { editor, roads, paths } = laid(path("road", [[0, 0], [100, 0]]));

    editor.run(roads.grab(["road"])({ kind: "scale", center: { x: 0, y: 0 }, factor: 2 })!.command);

    expect(paths()[0].points).toEqual([{ x: 0, y: 0 }, { x: 200, y: 0 }]);
    expect(paths()[0].width).toBe(40);
  });

  it("turns a path about the center given", () => {
    const { editor, roads, paths } = laid(path("road", [[0, 0], [100, 0]]));

    editor.run(roads.grab(["road"])({ kind: "rotate", center: { x: 0, y: 0 }, angle: Math.PI / 2 })!.command);

    expect(paths()[0].points[1].x).toBeCloseTo(0);
    expect(paths()[0].points[1].y).toBeCloseTo(100);
  });

  it("flips a path across its own middle", () => {
    const { editor, roads, paths } = laid(path("road", [[0, 0], [100, 50], [200, 0]]), path("lane", [[0, 0], [10, 0]]));

    editor.run(roads.grab(["road"])({ kind: "flip" })!.command);

    expect(paths()[0].points).toEqual([{ x: 200, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 0 }]);
    expect(paths()[1].points).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
  });

  it("pastes a copy under a new id, shifted by the offset", () => {
    const { editor, roads, paths } = laid(path("road", [[0, 0], [100, 0]]));

    const edit = roads.paste(roads.copy(["road"]), { x: 100, y: 100 });
    editor.run(edit.command);

    expect(paths()).toHaveLength(2);
    expect(edit.ids[0]).not.toBe("road");
    expect(paths()[1].points).toEqual([{ x: 100, y: 100 }, { x: 200, y: 100 }]);
  });

  it("removes a path, and undo puts it back", () => {
    const { editor, roads, paths } = laid(path("road", [[0, 0], [100, 0]]), path("river", [[0, 50], [100, 50]]));

    editor.run(roads.remove(["road"]));
    expect(paths().map((p) => p.id)).toEqual(["river"]);
    editor.undo();
    expect(paths().map((p) => p.id)).toEqual(["road", "river"]);
  });

  it("closes a path from the menu, but not one of two points", () => {
    const { roads, paths } = laid(path("road", [[0, 0], [100, 0], [50, 80]]), path("lane", [[0, 0], [10, 0]]));

    entry(roads.menu!(["road"]), "Closed").action();

    expect(paths()[0].closed).toBe(true);
    expect(entry(roads.menu!(["lane"]), "Closed").disabled).toBe(true);
  });
});
