import { describe, expect, it } from "vitest";
import type { Segment } from "$lib/walls/walls";
import { wallRuns } from "./wallRuns";

const wall = (x1: number, y1: number, x2: number, y2: number): Segment => ({ x1, y1, x2, y2 });
const square = [wall(0, 0, 100, 0), wall(100, 0, 100, 100), wall(0, 100, 100, 100), wall(0, 0, 0, 100)];
const points = (line: { x: number; y: number }[]) => line.map((p) => [p.x, p.y]);

describe("wallRuns", () => {
  it("joins a room's walls into one run round to where it started, whichever way each piece runs", () => {
    const runs = wallRuns(square);

    expect(runs).toHaveLength(1);
    expect(runs[0].closed).toBe(true);
    expect(points(runs[0].line)).toEqual([[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]]);
  });

  it("runs from one side of a doorway round to the other", () => {
    const withDoor = [wall(0, 0, 40, 0), wall(60, 0, 100, 0), ...square.slice(1)];

    const runs = wallRuns(withDoor);

    expect(runs).toHaveLength(1);
    expect(runs[0].closed).toBe(false);
    expect(points(runs[0].line)).toEqual([[40, 0], [0, 0], [0, 100], [100, 100], [100, 0], [60, 0]]);
  });

  it("stops runs where three walls meet", () => {
    const split = [wall(0, 0, 50, 0), wall(50, 0, 100, 0), wall(50, 0, 50, 100)];

    expect(wallRuns(split).map((run) => run.line.length)).toEqual([2, 2, 2]);
  });
});
