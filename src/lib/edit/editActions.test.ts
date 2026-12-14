import { describe, expect, it } from "vitest";
import type { Action } from "$lib/actions/action";
import { createMap, stampLayer } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { createStamp } from "$lib/stamps/stamp";
import { stampEditable } from "$lib/stamps/stampEditable";
import { Clipboard } from "./clipboard.svelte";
import { editActions } from "./editActions";
import { Selection } from "./selection";

const run = (actions: Action[], id: string) => actions.find((a) => a.id === id)?.run();

// One selected stamp at (150, 150) on a map of 100 pixel squares.
function editing(snap: boolean) {
  const map = createMap("Crypt", 10, 10, 100);
  const layerId = map.layers[0].id;
  const stamp = createStamp("chair.png", { x: 150, y: 150 }, 1);
  stampLayer(map, layerId).stamps.push(stamp);
  const selection = new Selection();
  selection.set([stamp.id]);
  const editor = new Editor(map);
  const layer = stampEditable(editor, layerId);
  const actions = editActions({
    editor,
    clipboard: new Clipboard(),
    layer: () => layer,
    selection: () => selection,
    snap: () => snap,
    cursor: () => null,
  });
  const stamps = () => stampLayer(editor.map, layerId).stamps;
  return { actions, stamps };
}

describe("edit actions", () => {
  it("nudges a square with snapping and five with Shift", () => {
    const { actions, stamps } = editing(true);

    run(actions, "selection.nudgeRight");
    run(actions, "selection.nudgeDownFar");

    expect(stamps()[0]).toMatchObject({ x: 250, y: 650 });
  });

  it("nudges a tenth of a square without snapping", () => {
    const { actions, stamps } = editing(false);

    run(actions, "selection.nudgeLeft");

    expect(stamps()[0].x).toBeCloseTo(140);
  });

  it("duplicates the selection", () => {
    const { actions, stamps } = editing(true);

    run(actions, "selection.duplicate");

    expect(stamps()).toHaveLength(2);
  });

  it("is offered only while a layer is being edited", () => {
    const actions = editActions({
      editor: new Editor(createMap("Crypt", 10, 10, 100)),
      clipboard: new Clipboard(),
      layer: () => null,
      selection: () => new Selection(),
      snap: () => true,
      cursor: () => null,
    });

    expect(actions.every((a) => a.enabled?.() === false)).toBe(true);
  });
});
