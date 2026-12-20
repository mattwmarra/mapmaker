import type { Action } from "$lib/actions/action";

export function gridActions(snapping: () => boolean, setSnapping: (on: boolean) => void): Action[] {
  return [
    {
      id: "grid.snap",
      label: "Snap to Grid",
      group: "Grid",
      scopes: ["global"],
      keys: ["KeyS", "Shift+Tab"],
      active: snapping,
      run: () => setSnapping(!snapping()),
    },
  ];
}
