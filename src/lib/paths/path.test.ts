import { describe, expect, it } from "vitest";
import type { Path } from "$lib/map/document";
import { centerLine, pathCovers, pathOutline, pathPieces, pathStrip, repeatLength, spanPoint } from "./path";

function road(points: [number, number][], changes: Partial<Path> = {}): Path {
  const at = points.map(([x, y]) => ({ x, y }));
  return { id: "road", asset: "road.png", points: at, width: 20, smooth: true, closed: false, fadeEnds: false, blocksLight: false, ...changes };
}

const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-6;

describe("centerLine", () => {
  it("passes through every point of a smooth path", () => {
    const path = road([[0, 0], [100, 40], [180, -30], [300, 0]]);

    const line = centerLine(path);

    for (const point of path.points) expect(line.some((p) => near(p, point))).toBe(true);
    expect(line[0]).toEqual(path.points[0]);
    expect(near(line.at(-1)!, path.points.at(-1)!)).toBe(true);
  });

  it("curves a smooth path between its points", () => {
    const path = road([[0, 0], [100, 100], [200, 0]]);

    expect(spanPoint(path, 0, 0.5).y).toBeGreaterThan(50);
  });

  it("runs a straight path straight between its points", () => {
    const path = road([[0, 0], [100, 100], [200, 0]], { smooth: false });

    expect(spanPoint(path, 0, 0.5)).toEqual({ x: 50, y: 50 });
    expect(centerLine(path).every((p) => near(p, { x: p.x, y: p.x <= 100 ? p.x : 200 - p.x }))).toBe(true);
  });

  it("joins a closed path's last point back to its first", () => {
    const path = road([[0, 0], [100, 0], [100, 100], [0, 100]], { closed: true });

    const line = centerLine(path);

    expect(near(line.at(-1)!, line[0])).toBe(true);
    expect(line.some((p) => p.x < 1 && p.y > 40 && p.y < 60)).toBe(true);
  });

  it("samples finely enough along a long straight run to fade its ends smoothly", () => {
    const path = road([[0, 0], [1000, 0]], { smooth: false });

    expect(centerLine(path).length).toBeGreaterThan(100);
  });
});

describe("pathStrip", () => {
  it("lays the strip the path's width across its line, left edge up for a path drawn rightward", () => {
    const { left, right } = pathStrip(road([[0, 0], [100, 0]], { smooth: false }));

    expect(left[0].y).toBeCloseTo(-10);
    expect(right[0].y).toBeCloseTo(10);
  });

  it("keeps the strip its full width through a square bend", () => {
    const { left, right } = pathStrip(road([[0, 0], [100, 0], [100, 100]], { smooth: false }));
    const corner = left.findIndex((_, i) => i > 0 && Math.abs(left[i].x - right[i].x) > 15);

    expect(Math.abs(left[corner].x - right[corner].x)).toBeCloseTo(20);
    expect(Math.abs(left[corner].y - right[corner].y)).toBeCloseTo(20);
  });

  it("fades an open path in and out over its ends", () => {
    const { alpha, along, length } = pathStrip(road([[0, 0], [200, 0]], { smooth: false, fadeEnds: true }));

    expect(alpha[0]).toBe(0);
    expect(alpha.at(-1)).toBe(0);
    expect(alpha[along.findIndex((d) => d >= length / 2)]).toBe(1);
  });

  it("leaves a closed path's ends unfaded, since it has none", () => {
    const { alpha } = pathStrip(road([[0, 0], [100, 0], [100, 100]], { closed: true, fadeEnds: true }));

    expect(alpha.every((a) => a === 1)).toBe(true);
  });

  it("lays no strip for a path whose points were dragged onto each other", () => {
    expect(pathStrip(road([[50, 50], [50, 50]])).left).toEqual([]);
  });

  it("matches a closed path's edges where it joins", () => {
    const { left, right } = pathStrip(road([[0, 0], [100, 0], [100, 100], [0, 100]], { closed: true }));

    expect(near(left[0], left.at(-1)!)).toBe(true);
    expect(near(right[0], right.at(-1)!)).toBe(true);
  });
});

describe("repeatLength", () => {
  it("repeats art at its own proportions for the path's width", () => {
    expect(repeatLength(road([[0, 0], [500, 0]]), 500, { width: 400, height: 100 })).toBe(80);
  });

  it("fits a closed path's art a whole number of times", () => {
    const length = repeatLength(road([[0, 0], [100, 0], [0, 100]], { closed: true }), 1000, { width: 300, height: 100 });

    expect(1000 / length).toBe(Math.round(1000 / length));
  });
});

describe("pathCovers", () => {
  it("covers points within half the width of its line", () => {
    const path = road([[0, 0], [200, 0]], { smooth: false });

    expect(pathCovers(path, { x: 100, y: 9 })).toBe(true);
    expect(pathCovers(path, { x: 100, y: 11 })).toBe(false);
  });

  it("covers the curve rather than the straight line between points", () => {
    const path = road([[0, 0], [100, 100], [200, 0]]);

    expect(pathCovers(path, spanPoint(path, 0, 0.5))).toBe(true);
    expect(pathCovers(path, { x: 50, y: 30 })).toBe(false);
  });

  it("covers a closed path's last side", () => {
    const path = road([[0, 0], [100, 0], [100, 100], [0, 100]], { smooth: false, closed: true });

    expect(pathCovers(path, { x: 0, y: 50 })).toBe(true);
  });
});

describe("pathPieces", () => {
  it("cuts a path into pieces about a width long that meet end to end", () => {
    const pieces = pathPieces(road([[0, 0], [200, 0]], { smooth: false }));

    expect(pieces).toHaveLength(10);
    expect(pieces[0]).toContainEqual({ x: 20, y: -10 });
    expect(pieces[1]).toContainEqual({ x: 20, y: -10 });
  });

  it("covers a closed path all the way round", () => {
    const pieces = pathPieces(road([[0, 0], [100, 0], [100, 100], [0, 100]], { smooth: false, closed: true }));
    const xs = pieces.flat().map((p) => p.x);

    expect(Math.min(...xs)).toBeCloseTo(-10);
    expect(Math.max(...xs)).toBeCloseTo(110);
  });
});

describe("pathOutline", () => {
  it("rings an open path once and a closed path on both edges", () => {
    expect(pathOutline(road([[0, 0], [100, 0]]))).toHaveLength(1);
    expect(pathOutline(road([[0, 0], [100, 0], [50, 80]], { closed: true }))).toHaveLength(2);
  });
});
