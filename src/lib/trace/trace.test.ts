import { describe, expect, it } from "vitest";
import { defaultExportSettings } from "$lib/export/exportMap";
import { universalVtt } from "$lib/export/universalVtt";
import { Editor } from "$lib/map/editor";
import { createMap, usedAssets, type MapDocument } from "$lib/map/document";
import { parseMap } from "$lib/map/parseMap";
import { fitToMap, matchGrid, setTrace, type Trace } from "./trace";

function sketch(fields: Partial<Trace> = {}): Trace {
  return { path: "C:/maps/sketch.png", x: 500, y: 400, scale: 1, rotation: 0, opacity: 0.5, visible: true, locked: false, ...fields };
}

function tracedMap(): MapDocument {
  return { ...createMap("Crypt", 10, 8, 100), trace: sketch() };
}

describe("setTrace", () => {
  it("lays a trace image on the map and undo takes it away", () => {
    const editor = new Editor(createMap("Crypt", 10, 8, 100));
    editor.run(setTrace(sketch()));
    expect(editor.map.trace).toEqual(sketch());
    editor.undo();
    expect(editor.map.trace).toBeNull();
  });

  it("brings a removed trace image back on undo, as it was", () => {
    const editor = new Editor(tracedMap());
    editor.run(setTrace(null));
    expect(editor.map.trace).toBeNull();
    editor.undo();
    expect(editor.map.trace).toEqual(sketch());
  });

  it("lands a scrubbed change as one undo step", () => {
    const editor = new Editor(tracedMap());
    editor.preview(setTrace(sketch({ opacity: 0.3 })));
    editor.preview(setTrace(sketch({ opacity: 0.2 })));
    editor.commitPreview();
    expect(editor.map.trace?.opacity).toBe(0.2);
    editor.undo();
    expect(editor.map.trace?.opacity).toBe(0.5);
  });

  it("marks the map as unsaved", () => {
    const editor = new Editor(createMap("Crypt", 10, 8, 100));
    editor.run(setTrace(sketch()));
    expect(editor.isDirty).toBe(true);
  });
});

describe("parseMap", () => {
  it("opens maps saved before trace images with none", () => {
    const { trace, ...older } = createMap("Crypt", 10, 8, 100);
    expect(trace).toBeNull();
    expect(parseMap(JSON.stringify(older)).trace).toBeNull();
  });

  it("keeps a saved trace image", () => {
    expect(parseMap(JSON.stringify(tracedMap())).trace).toEqual(sketch());
  });
});

describe("fitToMap", () => {
  it("centers a wide image and scales it to the map's width", () => {
    expect(fitToMap(createMap("Crypt", 10, 8, 100), { width: 2000, height: 1000 }, 0)).toEqual({ x: 500, y: 400, scale: 0.5 });
  });

  it("scales a tall image to the map's height", () => {
    expect(fitToMap(createMap("Crypt", 10, 8, 100), { width: 200, height: 400 }, 0)).toEqual({ x: 500, y: 400, scale: 2 });
  });

  it("fits a quarter-turned image by its turned size", () => {
    const { scale } = fitToMap(createMap("Crypt", 10, 8, 100), { width: 400, height: 200 }, Math.PI / 2);
    expect(scale).toBeCloseTo(2);
  });
});

describe("matchGrid", () => {
  it("scales the image so its squares are the map's size", () => {
    const fit = matchGrid(sketch({ scale: 2 }), { x: 300, y: 200 }, { x: 350, y: 200 }, 100);
    expect(fit.scale).toBe(4);
  });

  it("puts the first point on the nearest corner of the map's grid", () => {
    const trace = sketch();
    const first = { x: 310, y: 190 };
    const fit = matchGrid(trace, first, { x: 360, y: 190 }, 100);
    const moved = { x: fit.x + (first.x - trace.x) * (fit.scale / trace.scale), y: fit.y + (first.y - trace.y) * (fit.scale / trace.scale) };
    expect(moved.x).toBeCloseTo(300);
    expect(moved.y).toBeCloseTo(200);
  });

  it("works from points one square apart along any direction", () => {
    expect(matchGrid(sketch(), { x: 0, y: 0 }, { x: 30, y: 40 }, 100).scale).toBe(2);
  });
});

describe("exports", () => {
  it("leave the trace image out of the assets a save carries", () => {
    expect(usedAssets(tracedMap())).not.toContain(sketch().path);
  });

  it("leave the trace image out of the UniversalVTT file", () => {
    const vtt = universalVtt(tracedMap(), { ...defaultExportSettings(), format: "uvtt" }, []);
    expect(JSON.stringify(vtt)).not.toContain("sketch.png");
  });
});
