import { describe, expect, it } from "vitest";
import { updateLayer } from "./commands";
import { createMap } from "./document";
import { Editor } from "./editor";

function rename(editor: Editor, name: string) {
  editor.run(updateLayer(editor.map.layers[0].id, { name }));
}

describe("Editor", () => {
  it("undoes and redoes commands in order", () => {
    const editor = new Editor(createMap("Test", 10, 10));
    rename(editor, "Floor");
    rename(editor, "Stone");

    editor.undo();
    expect(editor.map.layers[0].name).toBe("Floor");
    editor.undo();
    expect(editor.map.layers[0].name).toBe("Ground");
    expect(editor.canUndo).toBe(false);
    editor.redo();
    expect(editor.map.layers[0].name).toBe("Floor");
  });

  it("drops the redo stack when a new command runs", () => {
    const editor = new Editor(createMap("Test", 10, 10));
    rename(editor, "Floor");
    editor.undo();

    rename(editor, "Stone");

    expect(editor.canRedo).toBe(false);
  });

  it("is clean again after undoing back to the saved state", () => {
    const editor = new Editor(createMap("Test", 10, 10));
    rename(editor, "Floor");
    editor.markSaved("test.mapmaker");
    expect(editor.isDirty).toBe(false);

    rename(editor, "Stone");
    expect(editor.isDirty).toBe(true);
    editor.undo();
    expect(editor.isDirty).toBe(false);
  });

  it("lands a series of previews as one undo step", () => {
    const editor = new Editor(createMap("Test", 10, 10));
    const id = editor.map.layers[0].id;

    editor.preview(updateLayer(id, { opacity: 0.8 }));
    editor.preview(updateLayer(id, { opacity: 0.5 }));
    editor.commitPreview();
    expect(editor.map.layers[0].opacity).toBe(0.5);

    editor.undo();
    expect(editor.map.layers[0].opacity).toBe(1);
    expect(editor.canUndo).toBe(false);
  });

  it("restores the map when a preview is cancelled", () => {
    const editor = new Editor(createMap("Test", 10, 10));

    editor.preview(updateLayer(editor.map.layers[0].id, { opacity: 0.5 }));
    editor.cancelPreview();

    expect(editor.map.layers[0].opacity).toBe(1);
    expect(editor.canUndo).toBe(false);
  });

  it("drops an uncommitted preview before undoing", () => {
    const editor = new Editor(createMap("Test", 10, 10));
    rename(editor, "Floor");

    editor.preview(updateLayer(editor.map.layers[0].id, { opacity: 0.5 }));
    editor.undo();

    expect(editor.map.layers[0]).toMatchObject({ name: "Ground", opacity: 1 });
  });

  it("notifies subscribers on subscribe and on every change", () => {
    const editor = new Editor(createMap("Test", 10, 10));
    let calls = 0;
    const unsubscribe = editor.subscribe(() => calls++);

    rename(editor, "Floor");
    editor.undo();
    unsubscribe();
    editor.redo();

    expect(calls).toBe(3);
  });
});
