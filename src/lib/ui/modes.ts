export type Mode = "place" | "edit" | "scatter" | "paint" | "structure" | "light";

export const modes: { id: Mode; label: string; shortcut?: string }[] = [
  { id: "place", label: "Place Mode" },
  { id: "edit", label: "Edit Mode", shortcut: "Tab" },
  { id: "scatter", label: "Scatter Mode" },
  { id: "paint", label: "Paint Mode" },
  { id: "structure", label: "Structure Mode" },
  { id: "light", label: "Light Mode" },
];
