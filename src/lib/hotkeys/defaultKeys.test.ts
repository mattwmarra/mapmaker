import { writable } from "svelte/store";
import { describe, expect, it } from "vitest";
import type { Action } from "$lib/actions/action";
import { searchAssetsAction } from "$lib/assets/searchAction";
import { Brush } from "$lib/brush/brush";
import { brushActions, eraseAction } from "$lib/brush/brushActions";
import { viewActions } from "$lib/canvas/viewActions";
import { Clipboard } from "$lib/edit/clipboard.svelte";
import { editActions, selectionActions } from "$lib/edit/editActions";
import { Selection } from "$lib/edit/selection";
import { drawingActions } from "$lib/floors/drawingActions";
import type { FloorSettings } from "$lib/floors/floorTool";
import { gridActions } from "$lib/grid/gridActions";
import { groupAssetsAction } from "$lib/groups/groupActions";
import { defaultLightSettings } from "$lib/lighting/light";
import { lightActions, lightShapeActions } from "$lib/lighting/lightActions";
import { createMap } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { mapActions } from "$lib/map/mapActions";
import { paletteAction } from "$lib/palette/palette";
import { defaultScatter } from "$lib/scatter/scatter";
import { Orientation } from "$lib/stamps/orientation";
import { PlaceOrder } from "$lib/stamps/placeOrder";
import { stampActions } from "$lib/stamps/stampActions";
import { structureActions } from "$lib/structures/structureActions";
import { swapActions } from "$lib/swap/swapActions";
import { ModeSwitch } from "$lib/ui/modeSwitch.svelte";
import { modeActions } from "$lib/ui/modes";
import { clashes, effectiveKeys } from "./keymap";
import { layouts } from "./layouts.fixture";

// Every action the page and the canvas register, with stand-ins for their state, since only ids, scopes and keys count.
function registeredActions(): Action[] {
  const editor = new Editor(createMap("Crypt", 10, 10));
  const nothing = () => {};
  const floor: FloorSettings = { drawing: "brush", erase: false };
  const light = () => defaultLightSettings();
  const paintDrawings = drawingActions("paint", "paint", () => floor);
  const structureTools = structureActions(() => "room", nothing);
  const lightShapes = lightShapeActions(light, nothing);
  const selecting = { escape: nothing, remove: nothing, canRemove: () => true, selectAll: nothing, canSelectAll: () => true };
  return [
    ...Object.values(mapActions(editor, nothing, nothing)),
    ...Object.values(selectionActions(selecting)),
    groupAssetsAction(() => null, nothing),
    searchAssetsAction(() => undefined),
    ...modeActions(new ModeSwitch(nothing), { paint: paintDrawings, structure: structureTools, light: lightShapes }),
    ...paintDrawings,
    ...drawingActions("floor", "structure.floor", () => floor),
    ...structureTools,
    ...lightShapes,
    ...gridActions(() => true, nothing),
    ...brushActions(new Brush()),
    eraseAction("scatter.erase", "scatter", () => defaultScatter()),
    eraseAction("paint.erase", "paint", () => floor),
    eraseAction("floor.erase", "structure.floor", () => floor),
    ...editActions({
      editor,
      clipboard: new Clipboard(),
      layer: () => null,
      selection: () => new Selection(),
      snap: () => true,
      cursor: () => null,
    }),
    ...stampActions(new Orientation(), new PlaceOrder(() => null)),
    ...swapActions({ editor, selection: new Selection(), layer: () => null, picked: () => null }),
    ...lightActions(light, nothing, writable(false)),
    ...viewActions(nothing, nothing, nothing),
    paletteAction(nothing),
  ];
}

describe("default keys", () => {
  it("gives every action its own id", () => {
    const ids = registeredActions().map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(Object.keys(layouts))("have no clashes on %s", (name) => {
    const bindings = effectiveKeys(registeredActions(), {}, layouts[name]);
    const clashing = bindings.flatMap(({ action, chords }) =>
      chords.flatMap((chord) => clashes(bindings, action, chord).map((other) => `${action.id} ${chord} ${other.id}`)),
    );
    expect(clashing).toEqual([]);
  });
});
