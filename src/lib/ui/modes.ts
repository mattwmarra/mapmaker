import type { Action } from "$lib/actions/action";
import type { ModeSwitch } from "./modeSwitch.svelte";

export type Mode = "place" | "edit" | "scatter" | "paint" | "structure" | "path" | "light";

// In the order a map is built, on the number keys: the ground, the rooms standing on it, the paths running between them,
// the props and the clutter around them, then the light. Edit comes last, since Tab toggles it.
export const modes: { id: Mode; label: string; description: string; icon: string }[] = [
  {
    id: "paint",
    label: "Paint",
    description: "Paint textures, terrain and water onto the ground",
    icon: "M10 2.5l3.5 3.5-5 5L5 7.5zM5 7.5 2.5 13.5 8.5 11",
  },
  {
    id: "structure",
    label: "Structure",
    description: "Draw rooms with walls, doors and windows",
    icon: "M2.5 13.5v-11h11v11zM2.5 8h5M10 8h3.5M7.5 2.5v8",
  },
  {
    id: "path",
    label: "Path",
    description: "Lay roads, rivers, fences and trails along a curve",
    icon: "M2.5 13.5C2.5 9 7.5 9.5 7.5 6c0-2-1.5-3.5-1.5-3.5M8 13.5C8 9 13 9.5 13 6c0-2-1.5-3.5-1.5-3.5",
  },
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
    icon: "M3.5 4h.5M11 3h.5M7.5 7.5h.5M3 11.5h.5M12 10h.5M8 13h.5",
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

// Where keys work, from everywhere down to the current tool.
export function keyScopes(active: Mode, placing: boolean, structureTool: string) {
  if (active === "place") return ["global", "place", placing ? "place.placing" : "place.selecting"];
  if (active === "structure") return ["global", "structure", `structure.${structureTool}`];
  return ["global", active];
}

// A mode key taps to switch and holds to borrow, and pressed again while its mode is active, it steps through the mode's
// tools, with Shift stepping back.
export function modeActions(modeSwitch: ModeSwitch, tools: Partial<Record<Mode, Action[]>>): Action[] {
  const switching = modes.map(({ id, label, description, icon }, i): Action => {
    const shown = { id: `mode.${id}`, label: `${label} Mode`, description, icon, group: "Modes", scopes: ["global"] };
    if (id === "edit") {
      return {
        ...shown,
        keys: ["Tab"],
        active: () => modeSwitch.mode === "edit",
        run: () => modeSwitch.choose(modeSwitch.mode === "edit" ? modeSwitch.previous : "edit"),
      };
    }
    return {
      ...shown,
      keys: [`Digit${i + 1}`],
      tools: tools[id]?.map((t) => t.id),
      active: () => modeSwitch.active === id,
      momentary: { borrow: () => modeSwitch.borrow(id), giveBack: () => modeSwitch.giveBack(id) },
      run: () => modeSwitch.choose(id),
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
      enabled: () => modeSwitch.mode === "place" || modeSwitch.mode === "scatter",
      momentary: { borrow: () => modeSwitch.borrow("edit"), giveBack: () => modeSwitch.giveBack("edit") },
      run: () => modeSwitch.choose("edit"),
    },
    {
      id: "mode.previous",
      label: "Previous Mode",
      group: "Modes",
      scopes: ["global"],
      keys: ["Backquote"],
      run: () => modeSwitch.choose(modeSwitch.previous),
    },
  ];
}
