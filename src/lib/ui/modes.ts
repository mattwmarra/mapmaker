export type Mode = "place" | "edit" | "scatter" | "light" | "wall";

export const modes: { id: Mode; label: string; shortcut?: string }[] = [
  { id: "place", label: "Place Mode" },
  { id: "edit", label: "Edit Mode", shortcut: "Tab" },
  { id: "scatter", label: "Scatter Mode" },
  { id: "light", label: "Light Mode" },
  { id: "wall", label: "Wall Mode" },
];
