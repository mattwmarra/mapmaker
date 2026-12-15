import type { Writable } from "svelte/store";
import type { Action } from "$lib/actions/action";
import type { LightShape } from "$lib/map/document";
import { shadowChange, type LightSettings } from "./light";

// Edits the selected light, or with none selected, sets up the next one drawn. done is false while a change is still
// being dragged or scrubbed.
type ChangeLight = (changes: Partial<LightSettings>, done: boolean) => void;

const shapes: { id: LightShape; label: string; description: string; icon: string }[] = [
  {
    id: "circle",
    label: "Circle",
    description: "Drag from the center out to the edge",
    icon: "M2.5 8a5.5 5.5 0 1 0 11 0 5.5 5.5 0 1 0-11 0",
  },
  {
    id: "line",
    label: "Line",
    description: "Drag from one end to the other",
    icon: "M4.5 5.5h7a2.5 2.5 0 0 1 0 5h-7a2.5 2.5 0 0 1 0-5z",
  },
  { id: "cone", label: "Cone", description: "Drag from the source toward where it points", icon: "M3 8 13.5 3.5v9Z" },
  {
    id: "gradient",
    label: "Gradient",
    description: "Drag from full strength to none",
    icon: "M2.5 3v10M13.5 3v10M5 8h6M9 6l2 2-2 2",
  },
  {
    id: "edge",
    label: "Edge",
    description: "Drag along an edge, such as a cliff top, then turn its knob to set which way it casts and how far",
    icon: "M2 6c2-3 4 1 6-1s4-2 6 0M4 7.5v5M8 6v6.5M12 5.5v7",
  },
];

export function lightShapeActions(light: () => LightSettings, change: ChangeLight): Action[] {
  return shapes.map(({ id, label, description, icon }) => ({
    id: `light.${id}`,
    label,
    description,
    icon,
    group: "Light",
    scopes: ["light"],
    active: () => light().shape === id,
    run: () => change({ shape: id }, true),
  }));
}

export function lightActions(light: () => LightSettings, change: ChangeLight, visionHeld: Writable<boolean>): Action[] {
  return [
    {
      id: "light.shadow",
      label: "Shadow",
      description: "Darkens instead of lighting",
      group: "Light",
      scopes: ["light"],
      keys: ["KeyX"],
      active: () => light().shadow,
      run: () => change(shadowChange(light(), !light().shadow), true),
    },
    // A gradient covers the whole map like the sun, so it is always global.
    {
      id: "light.global",
      label: "Global",
      description: "Reaches everything in range. Walls never stop it.",
      group: "Light",
      scopes: ["light"],
      keys: ["KeyG"],
      active: () => light().global,
      enabled: () => light().shape !== "gradient",
      run: () => change({ global: !light().global }, true),
    },
    {
      id: "light.vision",
      label: "Check Vision",
      description: "Shades what cannot be seen from the pointer while the key is down",
      group: "Light",
      scopes: ["light"],
      keys: ["KeyV"],
      run: () => {},
      hold: { press: () => visionHeld.set(true), release: () => visionHeld.set(false) },
    },
  ];
}
