export interface MenuItem {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
  action: () => void;
}

export type MenuEntry = MenuItem | "separator";

const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);

export function shortcut(key: string, shift = false) {
  if (isMac) return `${shift ? "⇧" : ""}⌘${key}`;
  return `Ctrl+${shift ? "Shift+" : ""}${key}`;
}
