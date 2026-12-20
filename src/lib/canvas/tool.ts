import type { Container } from "pixi.js";
import type { MenuEntry } from "$lib/ui/menu";
import type { MapScene } from "./scene";
import type { Point } from "./viewport";

export interface CanvasContext {
  overlay: Container;
  scene: MapScene;
  zoom(): number;
  setCursor(cursor: string): void;
  // Where a map point is in the window, for HTML laid over the canvas.
  toScreen(point: Point): Point;
}

// Points are in map pixels. The overlay sits above every layer and is for previews, never for map content.
export interface CanvasTool {
  attach(context: CanvasContext): void;
  detach(): void;
  down(point: Point, event: PointerEvent): void;
  move(point: Point, event: PointerEvent): void;
  up(): void;
  leave(): void;
  viewChanged(): void;
  // What right-clicking the point offers. A tool may select what is there first, so the entries act on it.
  menu?(point: Point): MenuEntry[];
  doubleClick?(point: Point): void;
  // Takes the wheel from zooming, such as Shift+scroll turning the next stamp, and says whether it did.
  wheel?(event: WheelEvent): boolean;
  // Photoshop's Alt+right-drag for brushes, in screen pixels from where the drag began.
  brushDrag?: { begin(): void; drag(dx: number, dy: number): void; end(): void };
}
