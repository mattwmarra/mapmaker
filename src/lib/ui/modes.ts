import type { Action } from "$lib/actions/action";

export type Mode = "place" | "edit" | "scatter" | "paint" | "structure" | "light";

export const modes: { id: Mode; label: string }[] = [
  { id: "place", label: "Place Mode" },
  { id: "edit", label: "Edit Mode" },
  { id: "scatter", label: "Scatter Mode" },
  { id: "paint", label: "Paint Mode" },
  { id: "structure", label: "Structure Mode" },
  { id: "light", label: "Light Mode" },
];

export function modeActions(editing: () => boolean, toggleEdit: () => void): Action[] {
  return [
    { id: "mode.edit", label: "Edit Mode", group: "Modes", scopes: ["global"], keys: ["Tab"], active: editing, run: toggleEdit },
  ];
}
