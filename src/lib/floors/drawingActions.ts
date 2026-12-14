import type { Action } from "$lib/actions/action";
import { floorDrawings, type FloorSettings } from "./floorTool";

// Paint mode and Structure mode's Floor tool draw the same ways, each with settings of its own, so `owner` keeps their
// ids apart.
export function drawingActions(owner: "paint" | "floor", scope: string, settings: () => FloorSettings): Action[] {
  return floorDrawings.map(({ id, label, title }) => ({
    id: `${owner}.${id}`,
    label,
    description: title,
    group: owner === "paint" ? "Paint" : "Structure",
    scopes: [scope],
    active: () => settings().drawing === id,
    run: () => (settings().drawing = id),
  }));
}
