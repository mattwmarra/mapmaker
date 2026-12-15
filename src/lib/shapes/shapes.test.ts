import { describe, expect, it } from "vitest";
import { createMap } from "$lib/map/document";
import {
  capsuleShape,
  corridorShape,
  ellipseShape,
  rectangleShape,
  shapeBounds,
  sizeLabel,
  squared,
  transformShape,
  typedSize,
  withinMap,
} from "./shapes";

describe("withinMap", () => {
  it("trims a shape at the map's edge", () => {
    const map = createMap("Test", 10, 10, 100);

    const trimmed = withinMap(rectangleShape({ x: 900, y: 900 }, { x: 1100, y: 1100 }), map);

    expect(shapeBounds(trimmed)).toEqual({ minX: 900, minY: 900, maxX: 1000, maxY: 1000 });
  });
});

describe("transformShape", () => {
  it("maps every corner of every ring", () => {
    const shape = rectangleShape({ x: 0, y: 0 }, { x: 20, y: 10 });

    const doubled = transformShape(shape, (p) => ({ x: p.x * 2, y: p.y * 2 }));

    expect(shapeBounds(doubled)).toEqual({ minX: 0, minY: 0, maxX: 40, maxY: 20 });
    expect(doubled[0][0]).toHaveLength(5);
  });
});

describe("rectangleShape", () => {
  it("closes the outline back on its first corner", () => {
    expect(rectangleShape({ x: 0, y: 0 }, { x: 20, y: 10 })).toEqual([
      [
        [
          [0, 0],
          [20, 0],
          [20, 10],
          [0, 10],
          [0, 0],
        ],
      ],
    ]);
  });
});

describe("ellipseShape", () => {
  it("fits inside the box dragged corner to corner", () => {
    const [[outline]] = ellipseShape({ x: 100, y: 0 }, { x: 0, y: 50 });

    expect(Math.min(...outline.map((p) => p[0]))).toBeCloseTo(0);
    expect(Math.max(...outline.map((p) => p[0]))).toBeCloseTo(100);
    expect(Math.max(...outline.map((p) => p[1]))).toBeCloseTo(50);
  });
});

describe("capsuleShape", () => {
  it("reaches a radius past both ends of the stroke", () => {
    const [[outline]] = capsuleShape({ x: 0, y: 0 }, { x: 100, y: 0 }, 10);

    expect(Math.min(...outline.map((p) => p[0]))).toBeCloseTo(-10);
    expect(Math.max(...outline.map((p) => p[0]))).toBeCloseTo(110);
    expect(Math.max(...outline.map((p) => Math.abs(p[1])))).toBeCloseTo(10);
  });
});

describe("squared", () => {
  it("stretches the shorter side of the drag to match the longer one", () => {
    expect(squared({ x: 10, y: 10 }, { x: -30, y: 20 })).toEqual({ x: -30, y: 50 });
  });
});

describe("corridorShape", () => {
  it("turns a square corner with a square outside corner", () => {
    const corridor = corridorShape(
      [
        { x: 50, y: 50 },
        { x: 350, y: 50 },
        { x: 350, y: 350 },
      ],
      100,
    );

    expect(corridor).toHaveLength(1);
    expect(shapeBounds(corridor)).toEqual({ minX: 50, minY: 0, maxX: 400, maxY: 350 });
    expect(corridor[0][0]).toHaveLength(7);
  });
});

describe("sizeLabel", () => {
  it("reads a size out in squares and feet", () => {
    expect(sizeLabel([600, 400], 100)).toBe("6 × 4 sq (30 × 20 ft)");
  });

  it("rounds a length off the grid to a tenth of a square", () => {
    expect(sizeLabel([141.42], 100)).toBe("1.4 sq (7 ft)");
  });
});

describe("typedSize", () => {
  it("reads a lone number as the width in feet", () => {
    expect(typedSize("30", 100)).toEqual({ width: 600, height: null });
  });

  it("reads both sides in feet", () => {
    expect(typedSize("30x20", 100)).toEqual({ width: 600, height: 400 });
  });

  it("reads squares from a trailing sq", () => {
    expect(typedSize("6x4sq", 100)).toEqual({ width: 600, height: 400 });
  });

  it("takes fractions of a square", () => {
    expect(typedSize("7.5", 100)).toEqual({ width: 150, height: null });
  });

  it("leaves the height to the drag until it is typed", () => {
    expect(typedSize("30x", 100)).toEqual({ width: 600, height: null });
  });

  it("rejects anything that is not a size", () => {
    expect(typedSize("x20", 100)).toBeNull();
    expect(typedSize("3.0.5", 100)).toBeNull();
  });
});
