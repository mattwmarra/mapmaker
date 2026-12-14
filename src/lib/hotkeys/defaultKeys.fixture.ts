import type { Action } from "$lib/actions/action";

// The default keys from the plan, standing in for the feature actions until each feature registers its own.
function action(id: string, scopes: string[], keys: string[], tools?: string[]): Action {
  return { id, label: id, group: "Test", scopes, keys, tools, run: () => {} };
}

const global = ["global"];
const selecting = ["edit", "place.selecting"];
const placing = ["place.placing"];
const brushes = ["scatter", "paint", "structure.floor"];

export const defaultActions: Action[] = [
  ...["place", "scatter", "paint", "structure", "light"].map((mode, i) =>
    action(`mode.${mode}`, global, [`Digit${i + 1}`], [`${mode}.tool`]),
  ),
  action("mode.edit", global, ["Tab"]),
  action("mode.borrowEdit", global, ["Ctrl"]),
  action("mode.previous", global, ["Backquote"]),
  action("pie", global, ["KeyQ"]),
  action("palette", global, ["Ctrl+KeyK"]),
  action("eyedropper", global, ["KeyI"]),
  action("view.pan", global, ["Space"]),
  action("view.zoomIn", global, ["Ctrl+Equal", "Ctrl+Shift+Equal", "Ctrl+NumpadAdd"]),
  action("view.zoomOut", global, ["Ctrl+Minus", "Ctrl+NumpadSubtract"]),
  action("view.fit", global, ["Ctrl+Digit0", "Ctrl+Numpad0"]),
  action("grid.snap", global, ["Shift+Tab"]),
  action("grid.show", global, ["Shift+KeyG"]),
  action("map.new", global, ["Ctrl+KeyN"]),
  action("map.open", global, ["Ctrl+KeyO"]),
  action("map.save", global, ["Ctrl+KeyS"]),
  action("map.saveAs", global, ["Ctrl+Shift+KeyS"]),
  action("map.export", global, ["Ctrl+KeyE"]),
  action("history.undo", global, ["Ctrl+KeyZ"]),
  action("history.redo", global, ["Ctrl+Shift+KeyZ", "Ctrl+KeyY"]),
  action("assets.group", global, ["Ctrl+KeyG"]),
  action("assets.search", global, ["Ctrl+KeyF"]),
  action("selection.escape", global, ["Escape"]),
  action("selection.delete", selecting, ["Delete"]),
  action("selection.cut", selecting, ["Ctrl+KeyX"]),
  action("selection.copy", selecting, ["Ctrl+KeyC"]),
  action("selection.paste", selecting, ["Ctrl+KeyV"]),
  action("selection.duplicate", selecting, ["Ctrl+KeyD"]),
  action("selection.selectAll", selecting, ["Ctrl+KeyA"]),
  action("selection.flip", selecting, ["KeyF"]),
  ...["Left", "Right", "Up", "Down"].flatMap((way) => [
    action(`selection.nudge${way}`, selecting, [`Arrow${way}`]),
    action(`selection.nudge${way}Far`, selecting, [`Shift+Arrow${way}`]),
  ]),
  action("selection.toFront", selecting, ["Ctrl+Shift+BracketRight"]),
  action("selection.toBack", selecting, ["Ctrl+Shift+BracketLeft"]),
  action("selection.blocksLight", selecting, ["KeyB"]),
  action("stamp.turn", placing, ["KeyR"]),
  action("stamp.turnBack", placing, ["Shift+KeyR"]),
  action("stamp.tilt", placing, ["Alt+KeyR"]),
  action("stamp.tiltBack", placing, ["Alt+Shift+KeyR"]),
  action("stamp.flip", placing, ["KeyF"]),
  action("stamp.blocksLight", placing, ["KeyB"]),
  action("brush.smaller", brushes, ["BracketLeft"]),
  action("brush.larger", brushes, ["BracketRight"]),
  action("paint.softer", ["paint"], ["Shift+BracketLeft"]),
  action("paint.harder", ["paint"], ["Shift+BracketRight"]),
  action("brush.erase", brushes, ["KeyX"]),
  action("light.shadow", ["light"], ["KeyX"]),
  action("light.global", ["light"], ["KeyG"]),
  action("light.duplicate", ["light"], ["Ctrl+KeyD"]),
  action("light.vision", ["light"], ["KeyV"]),
];
