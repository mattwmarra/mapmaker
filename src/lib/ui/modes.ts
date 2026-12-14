import type { Action } from "$lib/actions/action";

export type Mode = "place" | "edit" | "scatter" | "paint" | "structure" | "light";

// In the order of their number keys, with Edit last, since Tab toggles it. Icons are SVG paths on a 16 by 16 grid.
export const modes: { id: Mode; label: string; description: string; icon: string }[] = [
  {
    id: "place",
    label: "Place",
    description: "Stamp objects one at a time, or select and move them with nothing picked",
    icon: "M8 2v7M5 6l3 3 3-3M3 13h10",
  },
  {
    id: "scatter",
    label: "Scatter",
    description: "Brush objects on at random, such as rubble, trees or clutter",
    icon: "M3 4h1M11 3h1M7 7h1M3 11h1M12 10h1M8 13h1",
  },
  {
    id: "paint",
    label: "Paint",
    description: "Paint textures and terrain onto the ground",
    icon: "M10 2.5l3.5 3.5-5 5L5 7.5zM5 7.5 2.5 13.5 8.5 11",
  },
  {
    id: "structure",
    label: "Structure",
    description: "Draw rooms with walls, doors and windows",
    icon: "M2.5 13.5v-11h11v11zM2.5 8h5M10 8h3.5M7.5 2.5v8",
  },
  {
    id: "light",
    label: "Light",
    description: "Add lights and shadows, and check what can be seen",
    icon: "M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5",
  },
  {
    id: "edit",
    label: "Edit",
    description: "Select, move and change anything on the active layer",
    icon: "M4 2l8 6-3.5.8 2 4-1.6.8-2-4L4 12z",
  },
];

// How the page changes mode. A borrowed mode lasts until it is given back, and never moves to another layer for good.
export interface ModeSwitch {
  mode: () => Mode;
  active: () => Mode;
  previous: () => Mode;
  choose: (mode: Mode) => void;
  borrow: (mode: Mode) => void;
  giveBack: (mode: Mode) => void;
}

// A mode key taps to switch and holds to borrow, and pressed again while its mode is active, it steps through the ids in
// `tools`, with Shift stepping back.
export function modeActions(
  { mode, active, previous, choose, borrow, giveBack }: ModeSwitch,
  tools: Partial<Record<Mode, string[]>>,
): Action[] {
  const switching = modes.map(({ id, label, description, icon }, i): Action => {
    const shown = { id: `mode.${id}`, label: `${label} Mode`, description, icon, group: "Modes", scopes: ["global"] };
    if (id === "edit") {
      return {
        ...shown,
        keys: ["Tab"],
        active: () => mode() === "edit",
        run: () => choose(mode() === "edit" ? previous() : "edit"),
      };
    }
    return {
      ...shown,
      keys: [`Digit${i + 1}`],
      tools: tools[id],
      active: () => active() === id,
      momentary: { borrow: () => borrow(id), giveBack: () => giveBack(id) },
      run: () => choose(id),
    };
  });
  return [
    ...switching,
    // Ctrl borrows Edit for quick changes to stamps, so only while placing or scattering them.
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
    {
      id: "mode.previous",
      label: "Previous Mode",
      group: "Modes",
      scopes: ["global"],
      keys: ["Backquote"],
      run: () => choose(previous()),
    },
  ];
}
