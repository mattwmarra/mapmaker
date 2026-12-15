import type { Action } from "$lib/actions/action";
import { analysis } from "./analysis.svelte";

export const checkMapAction: Action = {
  id: "map.check",
  label: "Check Map…",
  description: "List what to fix before exporting, such as light leaks, narrow passages and empty rooms.",
  group: "File",
  scopes: ["global"],
  run: () => (analysis.checking = true),
};

export const flowViewAction: Action = {
  id: "view.flow",
  label: "Flow View",
  description: "Show how the rooms connect: loops, dead ends, chokepoints and distance from the way in.",
  group: "View",
  scopes: ["global"],
  active: () => analysis.flowShown,
  run: () => {
    analysis.flowShown = !analysis.flowShown;
    analysis.focus = null;
  },
};
