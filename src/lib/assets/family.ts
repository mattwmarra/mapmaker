import type { FoundAsset } from "./library";

// What the grid shows: results it can ask for by index, loaded a page at a time.
export interface AssetList {
  total: number;
  at: (index: number) => FoundAsset | undefined;
  load: (first: number, last: number) => void;
}

// A collapsed family opened in place, its variants standing where its representative was.
export interface Family {
  index: number;
  path: string;
  variants: FoundAsset[];
}

// Where a place in the grid falls in the search results. Every variant of an open family falls on its representative.
export function resultIndex(family: Family | null, index: number) {
  if (!family || index <= family.index) return index;
  if (index < family.index + family.variants.length) return family.index;
  return index - family.variants.length + 1;
}

export function withFamily(results: AssetList, family: Family | null): AssetList {
  if (!family) return results;
  const { index, variants } = family;
  return {
    get total() {
      return results.total + variants.length - 1;
    },
    at: (i) => (i >= index && i < index + variants.length ? variants[i - index] : results.at(resultIndex(family, i))),
    load: (first, last) => results.load(resultIndex(family, first), resultIndex(family, last)),
  };
}

// The run of a Shift+click from the library's run between the two results it falls on, with an open family's
// representative replaced by as many of its variants as the run covers.
export function familyRun(run: string[], family: Family | null, first: number, last: number) {
  if (!family) return run;
  const covered = family.variants
    .filter((_, i) => family.index + i >= first && family.index + i <= last)
    .map((v) => v.path);
  return run.flatMap((path) => (path === family.path ? covered : [path]));
}
