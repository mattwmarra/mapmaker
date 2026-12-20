import { offered, type Action } from "$lib/actions/action";

const selecting = ["Shift+click adds", "Shift turns by 15°, Alt by 90°"];

// Modifiers the tools read from the pointer rather than through an action, so no key list has them.
const pointerHints: Record<string, string[]> = {
  edit: selecting,
  "place.selecting": selecting,
  "place.placing": ["Shift+click places the same asset again", "Shift+scroll turns by 15°", "Alt+scroll scales"],
  light: ["Alt draws over a light"],
  scatter: ["Alt+right-drag sizes the brush"],
  "edit.group": ["Drag anywhere to move the whole group"],
};

// The footer's line for the active tool: what it does, then the keys that work here but not everywhere. Repeating keys,
// such as the eight nudges, would crowd it out. Ctrl lends Edit mode only while placing or scattering, so it counts as
// one of their keys.
export function toolHints(all: Action[], scopes: string[]) {
  const here = all.filter((a) => offered(a, scopes));
  const mode = here.find((a) => a.group === "Modes" && a.active?.());
  const tool = here.find((a) => mode?.tools?.includes(a.id) && a.active?.());
  return {
    description: tool?.description ?? mode?.description ?? "",
    keyed: here.filter((a) => !a.repeat && (a.id === "mode.borrowEdit" || !a.scopes.includes("global"))),
    pointer: scopes.flatMap((s) => pointerHints[s] ?? []),
  };
}
