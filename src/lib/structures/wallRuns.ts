import type { Point } from "$lib/canvas/viewport";
import type { Segment } from "$lib/walls/walls";

// A line of wall through its corners. A closed run goes round to where it started.
export interface WallRun {
  line: Point[];
  closed: boolean;
}

const key = (p: Point) => `${Math.round(p.x)},${Math.round(p.y)}`;
const endsOf = (wall: Segment): [Point, Point] => [
  { x: wall.x1, y: wall.y1 },
  { x: wall.x2, y: wall.y2 },
];

// Wall pieces joined end to end into the runs they make, so each run can turn its corners as one strip, the way
// DungeonDraft draws a wall along its points. A run stops where one piece ends alone, as at a doorway, or where three or
// more meet, as at a T.
export function wallRuns(walls: Segment[]): WallRun[] {
  const meeting = new Map<string, number[]>();
  walls.forEach((wall, i) => {
    for (const p of endsOf(wall)) meeting.set(key(p), [...(meeting.get(key(p)) ?? []), i]);
  });
  const used = new Set<number>();
  const passesThrough = (p: Point) => meeting.get(key(p))!.length === 2;

  // Along from one end of a piece and on through the pieces after it, until a stop or a piece already in a run.
  function follow(first: number, from: Point) {
    const line = [from];
    let piece: number | undefined = first;
    while (piece !== undefined && !used.has(piece)) {
      const current: number = piece;
      used.add(current);
      const [a, b] = endsOf(walls[current]);
      const at = key(a) === key(line.at(-1)!) ? b : a;
      line.push(at);
      piece = passesThrough(at) ? meeting.get(key(at))!.find((other) => other !== current) : undefined;
    }
    return line;
  }

  const runs: WallRun[] = [];
  walls.forEach((wall, i) => {
    for (const p of endsOf(wall)) if (!used.has(i) && !passesThrough(p)) runs.push({ line: follow(i, p), closed: false });
  });
  walls.forEach((wall, i) => {
    if (!used.has(i)) runs.push({ line: follow(i, endsOf(wall)[0]), closed: true });
  });
  return runs;
}
