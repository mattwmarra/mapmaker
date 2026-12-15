import type { Action } from "$lib/actions/action";
import type { Brush } from "./brush";

// Every mode that paints with a round brush.
const brushing = ["scatter", "paint", "structure.floor", "mask"];

export function brushActions(brush: Brush): Action[] {
  return [
    {
      id: "brush.smaller",
      label: "Smaller Brush",
      group: "Brush",
      scopes: brushing,
      keys: ["BracketLeft"],
      repeat: true,
      run: () => brush.step(-1),
    },
    {
      id: "brush.larger",
      label: "Larger Brush",
      group: "Brush",
      scopes: brushing,
      keys: ["BracketRight"],
      repeat: true,
      run: () => brush.step(1),
    },
  ];
}

// Scatter, Paint and the Floor tool each keep their own eraser setting, so each gets its own action on the same key.
export function eraseAction(id: string, scope: string, settings: () => { erase: boolean }): Action {
  return {
    id,
    label: "Erase",
    group: "Brush",
    scopes: [scope],
    keys: ["KeyX"],
    active: () => settings().erase,
    run: () => (settings().erase = !settings().erase),
  };
}
