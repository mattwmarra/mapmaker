import type { CanvasTool } from "$lib/canvas/tool";

// Stands in for a painting tool while nothing it can paint with is picked: a click asks for something, where it landed.
export function createPickPrompt(onprompt: (at: { x: number; y: number }) => void): CanvasTool {
  return {
    attach() {},
    detach() {},
    down(_, event) {
      onprompt({ x: event.clientX, y: event.clientY });
    },
    move() {},
    up() {},
    leave() {},
    viewChanged() {},
  };
}
