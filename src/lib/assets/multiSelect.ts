export interface ClickKeys {
  ctrl: boolean;
  shift: boolean;
}

// File-manager rules: a click selects one, Ctrl+click toggles one, Shift+click selects the run from the last click.
export function selectAssets(order: string[], selected: string[], anchor: string | null, clicked: string, keys: ClickKeys) {
  const from = anchor === null ? -1 : order.indexOf(anchor);
  if (keys.shift && from !== -1) {
    const to = order.indexOf(clicked);
    const run = order.slice(Math.min(from, to), Math.max(from, to) + 1);
    return { selected: keys.ctrl ? [...new Set([...selected, ...run])] : run, anchor };
  }
  if (keys.ctrl) {
    const toggled = selected.includes(clicked) ? selected.filter((p) => p !== clicked) : [...selected, clicked];
    return { selected: toggled, anchor: clicked };
  }
  return { selected: [clicked], anchor: clicked };
}
