import { offered, type Action } from "$lib/actions/action";
import type { LibraryAsset } from "$lib/assets/library";
import { kindNames } from "$lib/layers/kindNames";
import type { Layer } from "$lib/map/document";
import { fuzzyScore } from "./fuzzy";

// One line in the palette: an action, a layer to go to or an asset to place.
export interface Entry {
  // Unique across actions, layers and assets, so the palette can remember what was run.
  id: string;
  label: string;
  // The action's group, the layer's kind or the asset's folder.
  detail: string;
  // The action's key as the user's keyboard shows it, so the palette teaches the keymap.
  key: string;
  layer?: Layer["kind"];
  run: () => void;
}

// What the results show at most, since a search over a whole library can match thousands of assets.
const SHOWN = 50;
// Enough to lift something run lately over a slightly closer match, but not over a much closer one.
const RECENT_BONUS = 4;

export const paletteAction = (open: () => void): Action => ({
  id: "palette.open",
  label: "Command Palette",
  description: "Search every action, layer and asset",
  group: "View",
  scopes: ["global"],
  keys: ["Ctrl+KeyK"],
  run: open,
});

// Actions that only work while their key is down, as Space pans, have nothing to run. A tool from another mode switches
// to that mode first, so choosing Room from Paint mode starts drawing rooms.
export function actionEntries(all: Action[], scopes: string[], label: (id: string) => string): Entry[] {
  return all
    .filter((a) => !a.hold && (a.enabled?.() ?? true))
    .map((a) => ({
      id: a.id,
      label: a.label,
      detail: a.group,
      key: label(a.id),
      run: () => {
        const mode = all.find((m) => m.tools?.includes(a.id));
        if (mode && !offered(a, scopes)) mode.run();
        a.run();
      },
    }));
}

export function layerEntries(layers: Layer[], activate: (id: string) => void): Entry[] {
  return layers.toReversed().map((l) => ({
    id: `layer.${l.id}`,
    label: l.name,
    detail: kindNames[l.kind],
    key: "",
    layer: l.kind,
    run: () => activate(l.id),
  }));
}

export function assetEntries(assets: LibraryAsset[], place: (asset: LibraryAsset) => void): Entry[] {
  return assets.map((a) => ({ id: `asset.${a.path}`, label: a.name, detail: a.folder, key: "", run: () => place(a) }));
}

// Best match first, with what was run lately lifted. The detail only counts when the label alone misses, so "paint
// rect" finds Paint's Rectangle. With no query, what was run lately comes first, newest first, and the rest keep their
// order.
export function rank(entries: Entry[], query: string, recent: string[]) {
  if (!query.trim()) {
    const ran = recent.flatMap((id) => entries.filter((e) => e.id === id));
    return [...ran, ...entries.filter((e) => !recent.includes(e.id))].slice(0, SHOWN);
  }
  const scored = entries.flatMap((entry) => {
    const score = fuzzyScore(query, entry.label) ?? fuzzyScore(query, `${entry.detail} ${entry.label}`);
    if (score === null) return [];
    return [{ entry, score: score + (recent.includes(entry.id) ? RECENT_BONUS : 0) }];
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, SHOWN)
    .map((s) => s.entry);
}
