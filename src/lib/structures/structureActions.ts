import type { Action } from "$lib/actions/action";
import type { StructureTool } from "./structureMode.svelte";

const tools: { id: StructureTool; label: string; description: string }[] = [
  {
    id: "select",
    label: "Select",
    description: "Click a room, door or window to edit its structure. Drag a room to move it, or its handles to resize it.",
  },
  {
    id: "room",
    label: "Room",
    description: "Draw a room. One touching a structure joins it. Type 30, Tab, 20 while dragging for a 30 × 20 ft room.",
  },
  { id: "door", label: "Door", description: "Click a wall to put a door in it." },
  { id: "window", label: "Window", description: "Click a wall to put a window in it. Light and sight pass through it." },
  { id: "floor", label: "Floor", description: "Paint floor patterns with no walls, such as paths and yards." },
  { id: "walls", label: "Sight walls", description: "Draw walls and doors that only block sight, with no art." },
];

// The page chooses a tool, since a tool can need a layer of another kind.
export function structureActions(current: () => StructureTool, choose: (tool: StructureTool) => void): Action[] {
  return tools.map(({ id, label, description }) => ({
    id: `structure.${id}`,
    label,
    description,
    group: "Structure",
    scopes: ["structure"],
    active: () => current() === id,
    run: () => choose(id),
  }));
}
