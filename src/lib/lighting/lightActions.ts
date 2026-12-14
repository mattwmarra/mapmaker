import type { Writable } from "svelte/store";
import type { Action } from "$lib/actions/action";

export function lightActions(visionHeld: Writable<boolean>): Action[] {
  return [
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
