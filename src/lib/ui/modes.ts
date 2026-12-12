export type Mode = "place" | "edit";

export const modes: { id: Mode; label: string; shortcut?: string }[] = [
  { id: "place", label: "Place Mode" },
  { id: "edit", label: "Edit Mode", shortcut: "Tab" },
];
