import type { Point } from "$lib/canvas/viewport";
import { newId, type Stamp } from "$lib/map/document";

// Library images come in at their own pixels per square; scaling by the ratio makes a 1x1 asset fill one map square.
export function stampScale(mapCellSize: number, assetPixelsPerCell: number) {
  return mapCellSize / assetPixelsPerCell;
}

export function createStamp(asset: string, point: Point, scale: number): Stamp {
  return { id: newId(), asset, x: point.x, y: point.y, rotation: 0, scale, flipX: false, tint: "#ffffff", opacity: 1, blocksLight: false, dropShadow: true };
}
