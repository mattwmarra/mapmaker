import type { Point } from "$lib/canvas/viewport";
import type { Segment } from "$lib/walls/walls";

// How an open run ends: alone, as at a doorway; against a wall carrying on across, as the stem of a T does; or among
// other walls that end there too.
export type RunEnd = "alone" | "against" | "among";

// A line of wall through its corners. A closed run goes round to where it started.
export interface WallRun {
  line: Point[];
  closed: boolean;
  ends: [RunEnd, RunEnd];
}

const key = (p: Point) => `${Math.round(p.x)},${Math.round(p.y)}`;
const endsOf = (wall: Segment): [Point, Point] => [
  { x: wall.x1, y: wall.y1 },
  { x: wall.x2, y: wall.y2 },
];

// Which way a piece heads away from one of its ends.
function heading(wall: Segment, from: Point) {
  const [a, b] = endsOf(wall);
  const to = key(a) === key(from) ? b : a;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
}

// Wall pieces joined end to end into the runs they make, so each run can turn its corners as one strip, the way
// DungeonDraft draws a wall along its points. Where two pieces meet the run turns the corner. Where more meet it carries
// straight on across, as along the top of a T, and stops if no piece lies straight ahead, as at the T's stem.
export function wallRuns(walls: Segment[]): WallRun[] {
  const meeting = new Map<string, number[]>();
  walls.forEach((wall, i) => {
    for (const p of endsOf(wall)) meeting.set(key(p), [...(meeting.get(key(p)) ?? []), i]);
  });
  const used = new Set<number>();

  function next(piece: number, at: Point) {
    const others = meeting.get(key(at))!.filter((other) => other !== piece);
    if (others.length === 1) return others[0];
    const back = heading(walls[piece], at);
    return others.find((other) => {
      const on = heading(walls[other], at);
      return on.x * back.x + on.y * back.y < -0.999;
    });
  }

  // Along from one end of a piece and on through the pieces after it, until a stop or a piece already in a run. Gives
  // the line and the piece it ends on.
  function follow(first: number, from: Point) {
    const line = [from];
    let last = first;
    let piece: number | undefined = first;
    while (piece !== undefined && !used.has(piece)) {
      const current: number = piece;
      last = current;
      used.add(current);
      const [a, b] = endsOf(walls[current]);
      const at = key(a) === key(line.at(-1)!) ? b : a;
      line.push(at);
      piece = next(current, at);
    }
    return { line, last };
  }

  function endAt(piece: number, p: Point): RunEnd {
    const others = meeting.get(key(p))!.filter((other) => other !== piece);
    if (others.length === 0) return "alone";
    return others.some((other) => next(other, p) !== undefined) ? "against" : "among";
  }

  const runs: WallRun[] = [];
  walls.forEach((wall, i) => {
    for (const p of endsOf(wall)) {
      if (used.has(i) || next(i, p) !== undefined) continue;
      const { line, last } = follow(i, p);
      runs.push({ line, closed: false, ends: [endAt(i, line[0]), endAt(last, line.at(-1)!)] });
    }
  });
  walls.forEach((wall, i) => {
    if (!used.has(i)) runs.push({ line: follow(i, endsOf(wall)[0]).line, closed: true, ends: ["among", "among"] });
  });
  return runs;
}
