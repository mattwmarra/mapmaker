export type Mode = "place" | "edit" | "scatter";

export const modes: { id: Mode; label: string; shortcut?: string }[] = [
  { id: "place", label: "Place Mode" },
  { id: "edit", label: "Edit Mode", shortcut: "Tab" },
  { id: "scatter", label: "Scatter Mode" },
];
