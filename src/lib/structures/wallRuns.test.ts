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

  it("carries a run straight across a T and stops the stem against it", () => {
    const tee = [wall(0, 0, 50, 0), wall(50, 0, 100, 0), wall(50, 0, 50, 100)];

    const runs = wallRuns(tee);

    expect(runs.map((run) => points(run.line))).toEqual([[[0, 0], [50, 0], [100, 0]], [[50, 0], [50, 100]]]);
    expect(runs.map((run) => run.ends)).toEqual([
      ["alone", "alone"],
      ["against", "alone"],
    ]);
  });

  it("marks the ends at a doorway as stopping alone", () => {
    const withDoor = [wall(0, 0, 40, 0), wall(60, 0, 100, 0), ...square.slice(1)];

    expect(wallRuns(withDoor)[0].ends).toEqual(["alone", "alone"]);
  });

  it("marks walls that all end at one point as ending among each other", () => {
    const fork = [wall(0, 0, 50, 50), wall(100, 0, 50, 50), wall(50, 100, 50, 50)];

    expect(wallRuns(fork).map((run) => run.ends[1])).toEqual(["among", "among", "among"]);
  });
});
