export interface MenuItem {
  label: string;
  // The action whose key the menu shows beside it.
  shortcutId?: string;
  disabled?: boolean;
  checked?: boolean;
  action: () => void;
}

export type MenuEntry = MenuItem | "separator";
