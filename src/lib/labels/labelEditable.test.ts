import { describe, expect, it } from "vitest";
import type { CanvasContext } from "$lib/canvas/tool";
import { createLabelLayer, createMap, labelLayer, type Label } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { newLabel } from "./label";
import { labelEditable } from "./labelEditable";

// Every label's text draws 100 pixels wide and 20 high.
const canvas = { zoom: () => 1, scene: { labelSize: () => ({ width: 100, height: 20 }) } } as unknown as CanvasContext;

const labelAt = (x: number, y: number, changes: Partial<Label> = {}) => ({
  ...newLabel({ x, y }, 100, undefined),
  text: "Crypt",
  ...changes,
});

function labeled(...labels: Label[]) {
  const map = createMap("Crypt", 10, 10, 100);
  const layer = createLabelLayer("Labels");
  layer.labels = labels;
  map.layers.push(layer);
  const editor = new Editor(map);
  const labelsNow = () => labelLayer(editor.map, layer.id).labels;
  return { editor, labeling: labelEditable(editor, layer.id), labels: labelsNow };
}

describe("labelEditable", () => {
  it("picks the topmost label whose text is under the point", () => {
    const under = labelAt(100, 100);
    const over = labelAt(140, 100);
    const { labeling } = labeled(under, over);

    expect(labeling.itemAt({ x: 60, y: 100 }, canvas)).toBe(under.id);
    expect(labeling.itemAt({ x: 120, y: 100 }, canvas)).toBe(over.id);
    expect(labeling.itemAt({ x: 100, y: 115 }, canvas)).toBeNull();
  });

  it("finds left-aligned text to the right of its point", () => {
    const label = labelAt(100, 100, { align: "left" });
    const { labeling } = labeled(label);

    expect(labeling.itemAt({ x: 190, y: 100 }, canvas)).toBe(label.id);
    expect(labeling.itemAt({ x: 90, y: 100 }, canvas)).toBeNull();
  });

  it("finds turned text along its turn", () => {
    const label = labelAt(100, 100, { rotation: Math.PI / 2 });
    const { labeling } = labeled(label);

    expect(labeling.itemAt({ x: 100, y: 145 }, canvas)).toBe(label.id);
    expect(labeling.itemAt({ x: 145, y: 100 }, canvas)).toBeNull();
  });

  it("outlines the box the text fills", () => {
    const label = labelAt(100, 100);
    const { labeling } = labeled(label);

    expect(labeling.outline(label.id, canvas)).toEqual([
      [
        { x: 50, y: 90 },
        { x: 150, y: 90 },
        { x: 150, y: 110 },
        { x: 50, y: 110 },
      ],
    ]);
  });

  it("grows a label's text and outline as it scales", () => {
    const label = labelAt(100, 100, { size: 40, outline: { color: "#000000", width: 4 } });
    const { editor, labeling, labels } = labeled(label);

    editor.run(labeling.grab([label.id])({ kind: "scale", center: { x: 0, y: 100 }, factor: 2 })!.command);

    expect(labels()[0]).toMatchObject({ x: 200, size: 80, outline: { width: 8 } });
  });

  it("turns a label about the center of the turn", () => {
    const label = labelAt(100, 0);
    const { editor, labeling, labels } = labeled(label);

    editor.run(labeling.grab([label.id])({ kind: "rotate", center: { x: 0, y: 0 }, angle: Math.PI / 2 })!.command);

    expect(labels()[0].x).toBeCloseTo(0);
    expect(labels()[0].y).toBeCloseTo(100);
    expect(labels()[0].rotation).toBeCloseTo(Math.PI / 2);
  });

  it("mirrors where flipped labels sit and how they lean, keeping their text", () => {
    const left = labelAt(100, 100, { rotation: 0.3 });
    const right = labelAt(300, 100);
    const { editor, labeling, labels } = labeled(left, right);

    editor.run(labeling.grab([left.id, right.id])({ kind: "flip" })!.command);

    expect(labels()[0]).toMatchObject({ x: 300, rotation: -0.3, text: "Crypt" });
    expect(labels()[1]).toMatchObject({ x: 100 });
  });

  it("pastes copies under new ids at the offset", () => {
    const label = labelAt(100, 100);
    const { editor, labeling, labels } = labeled(label);

    const pasted = labeling.paste(labeling.copy([label.id]), { x: 100, y: 0 });
    editor.run(pasted.command);

    expect(labels()[1]).toMatchObject({ id: pasted.ids[0], x: 200, text: "Crypt" });
    expect(pasted.ids[0]).not.toBe(label.id);
  });
});
