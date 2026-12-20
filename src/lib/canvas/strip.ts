import type { Point } from "./viewport";

// A sharp bend would throw its corner far past the bend, so it is held to this many half widths.
const MITER_LIMIT = 2;

// A band of even width along a line. Left and right are its edges as seen looking the way the line runs, a pair to each
// point of the line.
export interface Strip {
  left: Point[];
  right: Point[];
  // How far along the line each pair lies, in map pixels.
  along: number[];
  length: number;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function unit(from: Point, to: Point) {
  const length = distance(from, to);
  return length === 0 ? null : { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
}

// Each pair of edges sits square to the line, mitered at a bend so the strip keeps its width through it. A closed line
// ends where it starts.
export function miteredStrip(line: Point[], closed: boolean, half: number): Strip {
  const last = line.length - 1;
  const strip: Strip = { left: [], right: [], along: [], length: 0 };
  if (line.length < 2) return strip;
  line.forEach((p, i) => {
    // A closed line's first and last points are the same, so they share their neighbors across the join.
    const before = closed && i === 0 ? line[last - 1] : line[Math.max(0, i - 1)];
    const after = closed && i === last ? line[1] : line[Math.min(last, i + 1)];
    const incoming = unit(before, p);
    const outgoing = unit(p, after);
    const segment = outgoing ?? incoming!;
    const sum = incoming && outgoing && { x: incoming.x + outgoing.x, y: incoming.y + outgoing.y };
    // Turning straight back leaves no heading between the two, so the strip squares off along the way it came.
    const tangent = (sum && unit({ x: 0, y: 0 }, sum)) ?? segment;
    // With y running down the map, this points to the right of the way the line heads.
    const normal = { x: -tangent.y, y: tangent.x };
    const miter = 1 / Math.max(1 / MITER_LIMIT, normal.x * -segment.y + normal.y * segment.x);
    strip.left.push({ x: p.x - normal.x * half * miter, y: p.y - normal.y * half * miter });
    strip.right.push({ x: p.x + normal.x * half * miter, y: p.y + normal.y * half * miter });
    if (i > 0) strip.length += distance(line[i - 1], p);
    strip.along.push(strip.length);
  });
  return strip;
}

// How far along a strip its art runs before repeating. Round a closed line the art fits a whole number of times, so it
// meets itself without a seam where the line joins.
export function repeatAlong(length: number, natural: number, closed: boolean) {
  return closed ? length / Math.max(1, Math.round(length / natural)) : natural;
}
