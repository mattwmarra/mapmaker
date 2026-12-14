import type { CanvasContext } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import type { Command } from "$lib/map/commands";
import type { Layer } from "$lib/map/document";
import type { Handle } from "$lib/structures/roomHandles";
import type { MenuEntry } from "$lib/ui/menu";
import type { Change } from "./transform";

// A change to a layer's items, with the ids the items have once it is made.
export interface Edit {
  command: Command;
  ids: string[];
}

// Items taken off a layer, which paste onto any layer of the same kind.
export interface Copied {
  kind: Layer["kind"];
  items: unknown[];
  // What a paste centers on the cursor.
  center: Point;
}

// What Edit mode needs to know about one kind of layer: what its items are, where they lie and how they change.
export interface EditableLayer {
  kind: Layer["kind"];
  ids(): string[];
  // The topmost item under the point.
  itemAt(point: Point, canvas: CanvasContext): string | null;
  // Rings around the item, for its outline, the selection's bounds and box selecting.
  outline(id: string, canvas: CanvasContext): Point[][];
  // Measures from the items as they are now, since every frame of a drag previews from where it began. Null when the
  // change leaves no room for them, such as a room dragged wholly over others.
  grab(ids: string[]): (change: Change) => Edit | null;
  // Rooms stretch from these instead of scaling from the corners, and stay square to the grid, so they never turn.
  stretchHandles?(ids: string[]): Handle[];
  remove(ids: string[]): Command;
  copy(ids: string[]): Copied;
  paste(copied: Copied, offset: Point): Edit;
  // Entries for this kind of item in the right-click menu, such as Blocks Light.
  menu?(ids: string[]): MenuEntry[];
  // Double-clicking the item, or empty canvas when there is none, such as to type a label's text.
  doubleClick?(point: Point, id: string | null, canvas: CanvasContext): void;
}
