import { describe, expect, it } from "vitest";
import { fitToScreen, screenToWorld, zoomAt } from "./viewport";

describe("zoomAt", () => {
  it("keeps the world point under the cursor in place", () => {
    const view = { x: 40, y: -20, zoom: 1.5 };
    const cursor = { x: 300, y: 200 };
    const before = screenToWorld(view, cursor);

    const after = screenToWorld(zoomAt(view, cursor, 2), cursor);

    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("clamps zoom to the allowed range", () => {
    const view = { x: 0, y: 0, zoom: 1 };

    expect(zoomAt(view, { x: 0, y: 0 }, 1000).zoom).toBe(8);
    expect(zoomAt(view, { x: 0, y: 0 }, 0.0001).zoom).toBe(0.05);
  });
});

describe("fitToScreen", () => {
  it("centers the map inside the screen", () => {
    const view = fitToScreen(1000, 500, 800, 800);

    expect(view.x).toBeCloseTo((800 - 1000 * view.zoom) / 2);
    expect(view.y).toBeCloseTo((800 - 500 * view.zoom) / 2);
    expect(1000 * view.zoom).toBeLessThan(800);
  });
});
