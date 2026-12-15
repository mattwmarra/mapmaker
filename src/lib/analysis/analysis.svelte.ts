import type { Point } from "$lib/canvas/viewport";
import type { Flow } from "./flow";

// Shared by the viewport header's toggle, the panels and the canvas.
class Analysis {
  flowShown = $state(false);
  checking = $state(false);
  // Worked out by the canvas as it draws the flow view, and only while it is shown, since it costs time on every edit.
  flow = $state.raw<Flow | null>(null);
  // The finding last clicked, which the canvas brings into view and rings. A new object each click, so clicking the same
  // finding again brings it back after panning away.
  focus = $state.raw<Point | null>(null);
}

export const analysis = new Analysis();
