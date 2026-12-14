import { tempDir, join } from "@tauri-apps/api/path";
import * as native from "@tauri-apps/plugin-dialog";

// Set when the dev server is started for an agent driving the app over the debugging port. A native dialog blocks the
// page until a person answers it, so instead every question is answered yes, messages go to the console, saves land in
// the temp folder, and opening a file is cancelled.
const unattended = import.meta.env.DEV && import.meta.env.VITE_MAPMAKER_UNATTENDED === "1";

export async function ask(text: string, options: native.ConfirmDialogOptions) {
  return unattended ? true : native.ask(text, options);
}

export async function message(text: string, options: native.MessageDialogOptions) {
  if (unattended) console.error(options.title, text);
  else await native.message(text, options);
}

export async function save(options: native.SaveDialogOptions) {
  return unattended ? join(await tempDir(), options.defaultPath ?? "untitled") : native.save(options);
}

export async function open<T extends native.OpenDialogOptions>(options: T): Promise<native.OpenDialogReturn<T> | null> {
  return unattended ? null : native.open(options);
}
