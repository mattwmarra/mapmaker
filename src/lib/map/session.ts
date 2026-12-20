import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ask } from "$lib/ui/dialogs";
import { parseMap } from "./parseMap";
import type { Editor } from "./editor";
import { confirmDiscard } from "./file";

// Long enough that a drag's previews don't each write the file, short enough that a crash loses next to nothing.
const KEEP_DELAY = 1000;

interface Recovery {
  mapJson: string;
  path: string | null;
}

// Offers back a map left unsaved when the app last closed, crashed or reloaded, then keeps the current map recoverable
// after every change until it is saved, and asks before a close throws changes away.
export async function keepRecoverable(editor: Editor) {
  const recovered = await invoke<Recovery | null>("recovered_map");
  if (recovered) {
    const map = parseMap(recovered.mapJson);
    const restore = await ask(`"${map.name}" had unsaved changes when Mapmaker last closed. Restore them?`, {
      title: "Unsaved map",
      okLabel: "Restore",
      cancelLabel: "Discard",
    });
    if (restore) editor.openUnsaved(map, recovered.path);
  }

  let timer = 0;
  // Each write waits for the one before, so a slow one can't land after a newer one or bring back a discarded map.
  let writing: Promise<unknown> = Promise.resolve();
  const write = (command: () => Promise<unknown>) =>
    (writing = writing.then(command).catch((e) => console.error("Keeping the map recoverable failed", e)));

  editor.subscribe(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (editor.isDirty) {
        const recovery: Recovery = { mapJson: JSON.stringify(editor.map), path: editor.path };
        write(() => invoke("keep_recovery", { recovery }));
      } else {
        write(() => invoke("forget_recovery"));
      }
    }, KEEP_DELAY);
  });

  await getCurrentWindow().onCloseRequested(async (event) => {
    if (await confirmDiscard(editor)) await write(() => invoke("forget_recovery"));
    else event.preventDefault();
  });
}
