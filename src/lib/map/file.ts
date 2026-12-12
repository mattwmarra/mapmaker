import { invoke } from "@tauri-apps/api/core";
import { ask, message, open, save } from "@tauri-apps/plugin-dialog";
import { parseMap, usedAssets } from "./document";
import type { Editor } from "./editor";

const filters = [{ name: "Mapmaker map", extensions: ["mapmaker"] }];

export async function saveMap(editor: Editor, saveAs = false) {
  const path = saveAs || !editor.path ? await save({ filters, defaultPath: `${editor.map.name}.mapmaker` }) : editor.path;
  if (!path) return;
  try {
    await invoke("save_map", { path, mapJson: JSON.stringify(editor.map), assets: usedAssets(editor.map) });
    editor.markSaved(path);
  } catch (error) {
    await message(String(error), { title: "Could not save map", kind: "error" });
  }
}

export async function confirmDiscard(editor: Editor) {
  if (!editor.isDirty) return true;
  return ask(`"${editor.map.name}" has unsaved changes. Discard them?`, {
    title: "Unsaved changes",
    kind: "warning",
    okLabel: "Discard",
    cancelLabel: "Cancel",
  });
}

export async function openMap(editor: Editor) {
  if (!(await confirmDiscard(editor))) return;
  const path = await open({ filters });
  if (!path) return;
  try {
    const json = await invoke<string>("load_map", { path });
    editor.open(parseMap(json), path);
  } catch (error) {
    await message(String(error), { title: "Could not open map", kind: "error" });
  }
}
