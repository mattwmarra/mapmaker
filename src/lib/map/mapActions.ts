import type { Action } from "$lib/actions/action";
import type { Editor } from "./editor";
import { openMap, saveMap } from "./file";

// New and Export open dialogs the page owns, so it passes in what opens them. Named, since the File and Edit menus list
// them one by one.
export function mapActions(editor: Editor, newMap: () => void, exportMap: () => void) {
  const file = (id: string, label: string, key: string, run: () => void): Action => ({
    id: `map.${id}`,
    label,
    group: "File",
    scopes: ["global"],
    keys: [key],
    run,
  });
  return {
    create: file("new", "New…", "Ctrl+KeyN", newMap),
    open: file("open", "Open…", "Ctrl+KeyO", () => openMap(editor)),
    save: file("save", "Save", "Ctrl+KeyS", () => saveMap(editor)),
    saveAs: file("saveAs", "Save As…", "Ctrl+Shift+KeyS", () => saveMap(editor, true)),
    exportMap: file("export", "Export…", "Ctrl+KeyE", exportMap),
    undo: {
      id: "history.undo",
      label: "Undo",
      group: "Edit",
      scopes: ["global"],
      keys: ["Ctrl+KeyZ"],
      repeat: true,
      run: () => editor.undo(),
    },
    redo: {
      id: "history.redo",
      label: "Redo",
      group: "Edit",
      scopes: ["global"],
      keys: ["Ctrl+Shift+KeyZ", "Ctrl+KeyY"],
      repeat: true,
      run: () => editor.redo(),
    },
  } satisfies Record<string, Action>;
}
