import { Assets, type Texture } from "pixi.js";
import { assetUrl } from "$lib/assets/library";
import type { Point } from "$lib/canvas/viewport";
import { layerShown, type MapDocument, type Stamp } from "$lib/map/document";
import { imageHull, stampOutline } from "./silhouette";

// Image outlines by asset, worked out the first time a stamp of that image blocks light.
const hulls = new Map<string, Point[]>();

export function assetHull(asset: string, texture: Texture) {
  let hull = hulls.get(asset);
  if (!hull) {
    hull = imageHull(texture.source.resource as CanvasImageSource, texture.width, texture.height);
    hulls.set(asset, hull);
  }
  return hull;
}

export const blockingStamps = (map: MapDocument) =>
  map.layers.flatMap((l) => (l.kind === "stamps" && layerShown(map, l) ? l.stamps.filter((s) => s.blocksLight) : []));

// For work away from the canvas, such as export. Pixi keeps loaded images, so those already on the map cost nothing.
export function loadOutlines(stamps: Stamp[]) {
  return Promise.all(
    stamps.map(async (stamp) => stampOutline(assetHull(stamp.asset, await Assets.load<Texture>(assetUrl(stamp.asset))), stamp)),
  );
}
