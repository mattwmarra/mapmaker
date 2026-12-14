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

// How the page changes mode. A borrowed mode lasts until it is given back, and never moves to another layer for good.
export interface ModeSwitch {
  mode: () => Mode;
  previous: () => Mode;
  choose: (mode: Mode) => void;
  borrow: (mode: Mode) => void;
  giveBack: (mode: Mode) => void;
}

export function modeActions({ mode, previous, choose, borrow, giveBack }: ModeSwitch): Action[] {
  return [
    {
      id: "mode.edit",
      label: "Edit Mode",
      group: "Modes",
      scopes: ["global"],
      keys: ["Tab"],
      active: () => mode() === "edit",
      run: () => choose(mode() === "edit" ? previous() : "edit"),
    },
    // Only for stamps, which are what Ctrl+click selects and drags while placing or scattering.
    {
      id: "mode.borrowEdit",
      label: "Borrow Edit Mode",
      group: "Modes",
      scopes: ["global"],
      keys: ["Ctrl"],
      enabled: () => mode() === "place" || mode() === "scatter",
      momentary: { borrow: () => borrow("edit"), giveBack: () => giveBack("edit") },
      run: () => choose("edit"),
    },
  ];
}
