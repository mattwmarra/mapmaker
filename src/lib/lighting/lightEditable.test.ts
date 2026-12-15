import { describe, expect, it } from "vitest";
import type { CanvasContext } from "$lib/canvas/tool";
import { createLightingLayer, createMap, lightingLayer, type Light } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { edgeHandle, edgeLight, edgeLine } from "./edge";
import { createLight, defaultLightSettings, lightReach } from "./light";
import { lightEditable } from "./lightEditable";

const canvas = { zoom: () => 1 } as CanvasContext;

// A light of 100 pixels' reach from the point.
const lightAt = (x: number, y: number, changes: Partial<Light> = {}) => ({
  ...createLight(defaultLightSettings(), { x, y }, { x: x + 100, y }),
  ...changes,
});

function lit(...lights: Light[]) {
  const map = createMap("Crypt", 10, 10, 100);
  const layer = createLightingLayer("Lighting");
  layer.lights = lights;
  map.layers.push(layer);
  const editor = new Editor(map);
  const lightsNow = () => lightingLayer(editor.map, layer.id).lights;
  return { editor, lighting: lightEditable(editor, layer.id), lights: lightsNow };
}

describe("lightEditable", () => {
  it("picks the overlapping light shining from nearest the click", () => {
    const under = lightAt(100, 100);
    const over = lightAt(105, 100);
    const { lighting } = lit(under, over);

    expect(lighting.itemAt({ x: 101, y: 100 }, canvas)).toBe(under.id);
    expect(lighting.itemAt({ x: 104, y: 100 }, canvas)).toBe(over.id);
    expect(lighting.itemAt({ x: 400, y: 400 }, canvas)).toBeNull();
  });

  it("grows a light's reach and width as it scales", () => {
    const line = lightAt(100, 100, { shape: "line", width: 40 });
    const { editor, lighting, lights } = lit(line);

    editor.run(lighting.grab([line.id])({ kind: "scale", center: { x: 100, y: 100 }, factor: 2 })!.command);

    expect(lightReach(lights()[0])).toBe(200);
    expect(lights()[0].width).toBe(80);
  });

  it("scales an edge's line and length together", () => {
    const edge = edgeLight({ ...defaultLightSettings(), shape: "edge", width: 50 }, [
      { x: 100, y: 100 },
      { x: 200, y: 50 },
      { x: 300, y: 100 },
    ]);
    const { editor, lighting, lights } = lit(edge);

    editor.run(lighting.grab([edge.id])({ kind: "scale", center: { x: 100, y: 100 }, factor: 2 })!.command);

    expect(edgeLine(lights()[0])).toEqual([
      { x: 100, y: 100 },
      { x: 300, y: 0 },
      { x: 500, y: 100 },
    ]);
    expect(edgeHandle(lights()[0])).toEqual({ x: 300, y: 100 });
  });

  it("moves both of a light's points", () => {
    const light = lightAt(100, 100);
    const { editor, lighting, lights } = lit(light);

    editor.run(lighting.grab([light.id])({ kind: "move", offset: { x: 50, y: 25 } })!.command);

    expect(lights()[0]).toMatchObject({ x1: 150, y1: 125, x2: 250, y2: 125 });
  });

  it("removes the lights asked for", () => {
    const light = lightAt(100, 100);
    const { editor, lighting, lights } = lit(light);

    editor.run(lighting.remove([light.id]));

    expect(lights()).toEqual([]);
  });

  it("pastes copies under new ids at the offset", () => {
    const light = lightAt(100, 100);
    const { editor, lighting, lights } = lit(light);

    const pasted = lighting.paste(lighting.copy([light.id]), { x: 100, y: 0 });
    editor.run(pasted.command);

    expect(lights()[1]).toMatchObject({ id: pasted.ids[0], x1: 200, x2: 300 });
    expect(pasted.ids[0]).not.toBe(light.id);
  });
});
