import { describe, expect, it } from "vitest";
import { createLabelLayer, createMap, labelLayer } from "$lib/map/document";
import { Editor } from "$lib/map/editor";
import { addLabels, removeLabels, setGmOnly, updateLabels } from "./commands";
import { newLabel } from "./label";

function crypt() {
  const map = createMap("Crypt", 10, 10, 100);
  const layer = createLabelLayer("Labels");
  map.layers.push(layer);
  const editor = new Editor(map);
  return { editor, layerId: layer.id, labels: () => labelLayer(editor.map, layer.id).labels };
}

const roomNumber = (text: string) => ({ ...newLabel({ x: 0, y: 0 }, 100, undefined), text });

describe("label commands", () => {
  it("takes back added labels on undo", () => {
    const { editor, layerId, labels } = crypt();

    editor.run(addLabels(layerId, [roomNumber("1"), roomNumber("2")]));
    editor.undo();

    expect(labels()).toEqual([]);
  });

  it("puts removed labels back in their places on undo", () => {
    const { editor, layerId, labels } = crypt();
    const [one, two, three] = [roomNumber("1"), roomNumber("2"), roomNumber("3")];
    editor.run(addLabels(layerId, [one, two, three]));

    editor.run(removeLabels(layerId, [two.id]));
    editor.undo();

    expect(labels().map((l) => l.text)).toEqual(["1", "2", "3"]);
  });

  it("restores a label's text and outline on undo", () => {
    const { editor, layerId, labels } = crypt();
    const label = roomNumber("1");
    editor.run(addLabels(layerId, [label]));
    const outline = label.outline;

    editor.run(updateLabels(layerId, new Map([[label.id, { text: "Vault", outline: { color: "#ff0000", width: 9 } }]])));
    editor.undo();

    expect(labels()[0]).toMatchObject({ text: "1", outline });
  });

  it("makes a layer GM-only and back on undo", () => {
    const { editor, layerId } = crypt();

    editor.run(setGmOnly(layerId, true));
    expect(labelLayer(editor.map, layerId).gmOnly).toBe(true);
    editor.undo();

    expect(labelLayer(editor.map, layerId).gmOnly).toBe(false);
  });
});
