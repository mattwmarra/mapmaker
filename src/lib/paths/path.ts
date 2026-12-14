import { distanceToSegment } from "$lib/canvas/geometry";
import type { Point } from "$lib/canvas/viewport";
import type { Path } from "$lib/map/document";

// Samples along the line for every width of path, close enough that bends stay round and faded ends ramp smoothly.
const SAMPLES_PER_WIDTH = 4;
// Enough that a curve between two close points still reads as a curve.
const MIN_CURVE_SAMPLES = 8;
// Keeps a path shrunk to a sliver from sampling its line millions of times.
const MAX_SPAN_SAMPLES = 256;
// A sharp bend in a straight path would throw its corner far past the bend, so it is held to this many half widths.
const MITER_LIMIT = 2;

export type PathLine = Pick<Path, "points" | "smooth" | "closed">;

// The strip along a path. Left and right are its edges as seen looking the way the path was drawn, a pair to each
// point sampled along its line.
export interface Strip {
  left: Point[];
  right: Point[];
  // How far along the line each pair lies, in map pixels.
  along: number[];
  // How opaque the strip is at each pair, which drops to nothing at a faded end.
  alpha: number[];
  length: number;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mix = (a: Point, b: Point, share: number) => ({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share });
const mirror = (p: Point, about: Point) => ({ x: 2 * about.x - p.x, y: 2 * about.y - p.y });

function unit(from: Point, to: Point) {
  const length = distance(from, to);
  return length === 0 ? null : { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
}

// Centripetal Catmull-Rom from b to c, which passes through every point and never loops or overshoots between points
// spaced unevenly, as clicked points are. Points dragged onto each other would make a knot of no length.
function curveAt(a: Point, b: Point, c: Point, d: Point, u: number) {
  const knot = (p: Point, q: Point) => Math.sqrt(distance(p, q)) || Number.EPSILON;
  const t1 = knot(a, b);
  const t2 = t1 + knot(b, c);
  const t3 = t2 + knot(c, d);
  const t = t1 + (t2 - t1) * u;
  const blend = (p: Point, q: Point, from: number, to: number) => mix(p, q, (t - from) / (to - from));
  const ab = blend(a, b, 0, t1);
  const bc = blend(b, c, t1, t2);
  const cd = blend(c, d, t2, t3);
  return blend(blend(ab, bc, 0, t2), blend(bc, cd, t1, t3), t1, t2);
}

export const spanCount = (path: PathLine) => (path.closed ? path.points.length : path.points.length - 1);

// The point a share u of the way along the span from point i to the next. An open path's ends curve as if the line
// carried on straight past them.
export function spanPoint(path: PathLine, span: number, u: number): Point {
  const { points } = path;
  const n = points.length;
  const at = (i: number) => points[(i + n) % n];
  const b = at(span);
  const c = at(span + 1);
  if (!path.smooth) return mix(b, c, u);
  const a = path.closed || span > 0 ? at(span - 1) : mirror(c, b);
  const d = path.closed || span + 2 < n ? at(span + 2) : mirror(b, c);
  return curveAt(a, b, c, d, u);
}

// The middle of the path as a run of points, sampled more finely the narrower the path. A closed line ends where it
// starts.
export function centerLine(path: PathLine & Pick<Path, "width">): Point[] {
  const step = path.width / SAMPLES_PER_WIDTH;
  const line = [path.points[0]];
  for (let span = 0; span < spanCount(path); span++) {
    const length = distance(spanPoint(path, span, 0), spanPoint(path, span, 1));
    const samples = Math.min(MAX_SPAN_SAMPLES, Math.max(path.smooth ? MIN_CURVE_SAMPLES : 1, Math.ceil(length / step)));
    for (let i = 1; i <= samples; i++) line.push(spanPoint(path, span, i / samples));
  }
  return line.filter((p, i) => i === 0 || distance(p, line[i - 1]) > 0);
}

// Each pair of edges sits square to the line, mitered at a bend so the strip keeps its width through it.
export function pathStrip(path: Path): Strip {
  const line = centerLine(path);
  const last = line.length - 1;
  const half = path.width / 2;
  const strip: Strip = { left: [], right: [], along: [], alpha: [], length: 0 };
  // Dragging a path's points onto each other leaves it no length to run along.
  if (line.length < 2) return strip;
  line.forEach((p, i) => {
    // A closed line's first and last points are the same, so they share their neighbors across the join.
    const before = path.closed && i === 0 ? line[last - 1] : line[Math.max(0, i - 1)];
    const after = path.closed && i === last ? line[1] : line[Math.min(last, i + 1)];
    const incoming = unit(before, p);
    const outgoing = unit(p, after);
    const segment = outgoing ?? incoming!;
    const sum = incoming && outgoing && { x: incoming.x + outgoing.x, y: incoming.y + outgoing.y };
    // Turning straight back leaves no heading between the two, so the strip squares off along the way it came.
    const tangent = (sum && unit({ x: 0, y: 0 }, sum)) ?? segment;
    // With y running down the map, this points to the right of the way the path heads.
    const normal = { x: -tangent.y, y: tangent.x };
    const miter = 1 / Math.max(1 / MITER_LIMIT, normal.x * -segment.y + normal.y * segment.x);
    strip.left.push({ x: p.x - normal.x * half * miter, y: p.y - normal.y * half * miter });
    strip.right.push({ x: p.x + normal.x * half * miter, y: p.y + normal.y * half * miter });
    if (i > 0) strip.length += distance(line[i - 1], p);
    strip.along.push(strip.length);
  });
  const fade = path.fadeEnds && !path.closed ? Math.min(path.width, strip.length / 2) : 0;
  strip.alpha = strip.along.map((d) => (fade > 0 ? Math.min(1, d / fade, (strip.length - d) / fade) : 1));
  return strip;
}

// How far along the path the art runs before it repeats, keeping its proportions at the path's width. A closed path
// fits it a whole number of times, so the art meets itself without a seam where the path joins.
export function repeatLength(path: Path, length: number, art: { width: number; height: number }) {
  const natural = (art.width * path.width) / art.height;
  return path.closed ? length / Math.max(1, Math.round(length / natural)) : natural;
}

// Rings around the strip: one around an open path, and the outer and inner edges of a closed one.
export function pathOutline(path: Path): Point[][] {
  const { left, right } = pathStrip(path);
  return path.closed ? [left, right] : [[...left, ...right.toReversed()]];
}

// A path blocks light the way a stamp does, from outlines. Its strip bends, and a closed one rings a hole no single
// outline could leave lit, so it is cut into pieces about a width long, each close enough to convex to cast a clean
// shadow.
export function pathPieces(path: Path) {
  const { left, right } = pathStrip(path);
  const pieces: Point[][] = [];
  for (let start = 0; start < left.length - 1; start += SAMPLES_PER_WIDTH) {
    const end = Math.min(start + SAMPLES_PER_WIDTH, left.length - 1) + 1;
    pieces.push([...left.slice(start, end), ...right.slice(start, end).toReversed()]);
  }
  return pieces;
}

export function pathCovers(path: Path, point: Point) {
  const line = centerLine(path);
  return line.some((p, i) => i > 0 && distanceToSegment(point, line[i - 1], p) <= path.width / 2);
}
