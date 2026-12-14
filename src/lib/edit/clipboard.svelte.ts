import type { Copied } from "./editable";

// Shared by the menus, the keys and the edit tool, and outlives any one layer, so items copied on one paste onto
// another of the same kind.
export class Clipboard {
  copied = $state.raw<Copied | null>(null);
}
