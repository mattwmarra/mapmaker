import type { Container } from "pixi.js";
import type { MapScene } from "./scene";
import type { Point } from "./viewport";

// Points are in map pixels. The overlay sits above every layer and is for previews, never for map content.
export interface CanvasTool {
  attach(overlay: Container, scene: MapScene): void;
  detach(): void;
  down(point: Point, event: PointerEvent): void;
  move(point: Point): void;
  up(): void;
  leave(): void;
}
