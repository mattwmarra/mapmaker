import type { Point } from "$lib/canvas/viewport";
import type { Label } from "$lib/map/document";

export interface OpenLabel {
  label: Label;
  // Where the label's point is in the window, and how many window pixels a map pixel takes there.
  at: Point;
  zoom: number;
  finish(text: string): void;
}

// The label being typed into, shared by the edit tool that opens it and the box laid over the canvas to type in.
export const labelEditing = $state<{ open: OpenLabel | null }>({ open: null });
