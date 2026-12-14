import type { Point } from "$lib/canvas/viewport";
import type { Stamp } from "$lib/map/document";

// Plenty for the outline of a shadow, and cheap to read back from any image.
const SAMPLE_SIZE = 64;
const SOLID_ALPHA = 128;
// Drop shadows, like those under Forgotten Adventures assets, are black at up to about 220 alpha. A pixel that dark and
// not quite opaque is taken for shadow, so the outline hugs the object itself; its black ink lines are opaque.
const SHADOW_SHADE = 32;
const OPAQUE_ALPHA = 240;

function isSolid(rgba: ArrayLike<number>, pixel: number) {
  const i = pixel * 4;
  const alpha = rgba[i + 3];
  return alpha >= SOLID_ALPHA && (alpha >= OPAQUE_ALPHA || Math.max(rgba[i], rgba[i + 1], rgba[i + 2]) >= SHADOW_SHADE);
}

const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

// Andrew's monotone chain.
function convexHull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (from: Point[]) => {
    const chain: Point[] = [];
    for (const p of from) {
      while (chain.length >= 2 && cross(chain[chain.length - 2], chain[chain.length - 1], p) <= 0) chain.pop();
      chain.push(p);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

// The convex hull of an image's solid pixels, in pixels from its center. A hull keeps a shadow to a handful of edges,
// and most things that block light, such as trees, rocks, pillars and crates, are close to convex. The pixels are RGBA,
// row by row, as a canvas reads them back.
export function solidHull(rgba: ArrayLike<number>, width: number, height: number): Point[] {
  const edges: Point[] = [];
  for (let y = 0; y < height; y++) {
    let first = -1;
    let last = -1;
    for (let x = 0; x < width; x++) {
      if (!isSolid(rgba, y * width + x)) continue;
      if (first < 0) first = x;
      last = x;
    }
    if (first < 0) continue;
    edges.push({ x: first, y }, { x: first, y: y + 1 }, { x: last + 1, y }, { x: last + 1, y: y + 1 });
  }
  if (edges.length === 0) return [];
  return convexHull(edges).map((p) => ({ x: p.x - width / 2, y: p.y - height / 2 }));
}

// Where an image's outline lands on the map under a stamp of it, placed the way the stamp's sprite is.
export function stampOutline(hull: Point[], stamp: Stamp): Point[] {
  const cos = Math.cos(stamp.rotation);
  const sin = Math.sin(stamp.rotation);
  const scaleX = stamp.flipX ? -stamp.scale : stamp.scale;
  return hull.map((p) => {
    const x = p.x * scaleX;
    const y = p.y * stamp.scale;
    return { x: stamp.x + x * cos - y * sin, y: stamp.y + x * sin + y * cos };
  });
}

// Reads the image back at a small size, so big stamps cost no more than small ones.
export function imageHull(image: CanvasImageSource, width: number, height: number): Point[] {
  const scale = Math.min(1, SAMPLE_SIZE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data;
  return solidHull(rgba, canvas.width, canvas.height).map((p) => ({ x: p.x / scale, y: p.y / scale }));
}
