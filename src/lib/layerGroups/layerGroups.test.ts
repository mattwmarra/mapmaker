import { describe, expect, it } from "vitest";
import { createLayerGroup, createMap, createPaintLayer, layerLocked, layerShown, type MapDocument } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { groupLayer, placeGroup, placeLayer, removeGroup, ungroup, updateGroup } from "./groupCommands";
import { dropOnRow, rowId, stackRows, type StackRow } from "./stackRows";

// Layers named bottom to top. Each name in a group's list joins that group.
function stack(names: string[], groups: Record<string, string[]> = {}) {
  const map = createMap("Keep", 10, 10);
  map.layers = names.map((name) => ({ ...createPaintLayer(name), id: name }));
  for (const [name, members] of Object.entries(groups)) {
    map.groups.push({ ...createLayerGroup(name), id: name });
    for (const layer of map.layers) if (members.includes(layer.name)) layer.group = name;
  }
  return new Editor(map);
}

const order = (map: MapDocument) => map.layers.map((l) => (l.group ? `${l.group}/${l.name}` : l.name));
const row = (rows: StackRow[], id: string) => rows.find((r) => rowId(r) === id)!;

describe("group commands", () => {
  it("groups a layer where it stands, and undoing takes the group away", () => {
    const editor = stack(["a", "b"]);

    editor.run(groupLayer("a", { ...createLayerGroup("G"), id: "G" }));
    expect(order(editor.map)).toEqual(["G/a", "b"]);

    editor.undo();
    expect(order(editor.map)).toEqual(["a", "b"]);
    expect(editor.map.groups).toEqual([]);
  });

  it("ungroups its layers in place", () => {
    const editor = stack(["a", "b", "c"], { G: ["a", "b"] });

    editor.run(ungroup("G"));

    expect(order(editor.map)).toEqual(["a", "b", "c"]);
    expect(editor.map.groups).toEqual([]);
  });

  it("removes a group with its layers, and undoing puts both back", () => {
    const editor = stack(["a", "b", "c"], { G: ["b", "c"] });

    editor.run(removeGroup("G"));
    expect(order(editor.map)).toEqual(["a"]);

    editor.undo();
    expect(order(editor.map)).toEqual(["a", "G/b", "G/c"]);
    expect(editor.map.groups.map((g) => g.id)).toEqual(["G"]);
  });

  it("drops a group once its last layer moves out", () => {
    const editor = stack(["a", "b"], { G: ["a"] });

    editor.run(placeLayer("a", "b", true, null));
    expect(order(editor.map)).toEqual(["b", "a"]);
    expect(editor.map.groups).toEqual([]);

    editor.undo();
    expect(order(editor.map)).toEqual(["G/a", "b"]);
    expect(editor.map.groups.map((g) => g.id)).toEqual(["G"]);
  });

  it("moves a group's layers together, in their order", () => {
    const editor = stack(["a", "b", "c", "d"], { G: ["a", "b"] });

    editor.run(placeGroup("G", "d", true));

    expect(order(editor.map)).toEqual(["c", "d", "G/a", "G/b"]);
  });

  it("hides and locks every layer in a hidden or locked group", () => {
    const editor = stack(["a", "b"], { G: ["a"] });

    editor.run(updateGroup("G", { visible: false, locked: true }));

    const [a, b] = editor.map.layers;
    expect([layerShown(editor.map, a), layerLocked(editor.map, a)]).toEqual([false, true]);
    expect([layerShown(editor.map, b), layerLocked(editor.map, b)]).toEqual([true, false]);
  });
});

describe("stackRows", () => {
  it("lists a group's row just above its layers, top of the stack first", () => {
    const editor = stack(["a", "b", "c"], { G: ["a", "b"] });

    expect(stackRows(editor.map, new Set()).map(rowId)).toEqual(["c", "G", "b", "a"]);
  });

  it("leaves out the layers of a closed group", () => {
    const editor = stack(["a", "b", "c"], { G: ["a", "b"] });

    expect(stackRows(editor.map, new Set(["G"])).map(rowId)).toEqual(["c", "G"]);
  });
});

describe("dropOnRow", () => {
  function drop(editor: Editor, from: string, to: string) {
    const rows = stackRows(editor.map, new Set());
    const command = dropOnRow(rows, row(rows, from), row(rows, to));
    if (command) editor.run(command);
    return order(editor.map);
  }

  it("puts a layer dragged up onto a group's row just above the group, outside it", () => {
    expect(drop(stack(["a", "b", "c"], { G: ["b", "c"] }), "a", "G")).toEqual(["G/b", "G/c", "a"]);
  });

  it("puts a layer dragged down onto a group's row at the top of the group", () => {
    expect(drop(stack(["a", "b", "c"], { G: ["a", "b"] }), "c", "G")).toEqual(["G/a", "G/b", "G/c"]);
  });

  it("takes a layer dropped among a group's layers into the group", () => {
    expect(drop(stack(["a", "b", "c"], { G: ["a", "b"] }), "c", "b")).toEqual(["G/a", "G/c", "G/b"]);
  });

  it("takes a layer dropped beside ungrouped layers out of its group", () => {
    expect(drop(stack(["a", "b", "c"], { G: ["b", "c"] }), "b", "a")).toEqual(["b", "a", "G/c"]);
  });

  it("lands a group dropped on another group's layer beside that whole group", () => {
    const editor = stack(["a", "b", "c", "d"], { G: ["a", "b"], H: ["c", "d"] });

    expect(drop(editor, "G", "c")).toEqual(["H/c", "H/d", "G/a", "G/b"]);
  });

  it("does nothing for a group dropped on its own layer", () => {
    expect(drop(stack(["a", "b"], { G: ["a", "b"] }), "G", "a")).toEqual(["G/a", "G/b"]);
  });
});
