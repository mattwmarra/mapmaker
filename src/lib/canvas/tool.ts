import type { Container } from "pixi.js";
import type { Point } from "./viewport";

// Points are in map pixels. The overlay sits above every layer and is for previews, never for map content.
export interface CanvasTool {
  attach(overlay: Container): void;
  detach(): void;
  down(point: Point): void;
  move(point: Point): void;
  leave(): void;
}
