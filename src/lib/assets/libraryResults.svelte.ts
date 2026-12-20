import { listen } from "@tauri-apps/api/event";
import { SvelteMap } from "svelte/reactivity";
import type { Scope } from "./folders";
import { LIBRARY_CHANGED, searchLibrary, type FoundAsset, type LibraryQuery } from "./library";
import { recentAssets } from "./recent.svelte";
import type { AssetTab } from "./tabs";

export const PAGE_SIZE = 200;
// About the gap between two keys of a typed word, so a search runs once the typing pauses rather than on every letter.
const TYPING_DELAY = 120;

// The pages holding the results from first to last, both included.
export function pagesIn(first: number, last: number) {
  const pages = [];
  for (let page = Math.floor(first / PAGE_SIZE); page <= Math.floor(last / PAGE_SIZE); page++) pages.push(page);
  return pages;
}

export function libraryQuery(tab: AssetTab, text: string, scope: Scope | null, collapse: boolean): LibraryQuery {
  const query = text.trim();
  const sort = recentAssets.sortFor(query !== "");
  return {
    categories: tab.categories,
    query,
    source: scope?.source ?? null,
    folder: scope?.folder ?? null,
    sort,
    recent: sort === "recent" ? recentAssets.paths(tab.kind) : [],
    collapse,
  };
}

const sameQuery = (a: LibraryQuery, b: LibraryQuery) => JSON.stringify(a) === JSON.stringify(b);

// One search of the library, fetched a page at a time as the grid scrolls to it, since a search can match a hundred
// thousand images.
export class LibraryResults {
  // The query the results are for, replaced when a new search starts.
  query = $state.raw<LibraryQuery | null>(null);
  total = $state(0);
  excludedMatches = $state(0);
  indexing = $state(false);
  // The first page has come back, so no results means no matches rather than not yet.
  answered = $state(false);
  error = $state("");
  private pages = new SvelteMap<number, FoundAsset[]>();
  // Only for deciding what to fetch, which nothing on screen shows.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  private requested = new Set<number>();
  private shown = { first: 0, last: 0 };
  // Counts searches and refreshes, so a page that comes back after a newer one started is dropped.
  private searches = 0;
  private typing: ReturnType<typeof setTimeout> | null = null;

  at(index: number) {
    return this.pages.get(Math.floor(index / PAGE_SIZE))?.[index % PAGE_SIZE];
  }

  // A change to the typed words waits for the typing to pause; any other change searches straight away.
  search(next: LibraryQuery) {
    if (this.typing) clearTimeout(this.typing);
    const current = this.query;
    if (current && sameQuery(next, current)) return;
    if (current && sameQuery({ ...next, query: current.query }, current)) {
      this.typing = setTimeout(() => this.start(next), TYPING_DELAY);
    } else {
      this.start(next);
    }
  }

  // Asks for the pages of these results that have not been asked for yet.
  load(first: number, last: number) {
    this.shown = { first, last };
    if (!this.query) return;
    for (const page of pagesIn(first, last)) {
      if (this.requested.has(page)) continue;
      this.requested.add(page);
      this.fetch(this.query, page);
    }
  }

  // The same search again, for an index that changed under it. The old pages stay on screen until the new ones arrive,
  // so thumbnails do not blink each time a source finishes indexing.
  refresh() {
    this.searches++;
    this.requested.clear();
    this.load(this.shown.first, this.shown.last);
  }

  // Runs the search again whenever the library changes. Returns the function that stops it.
  connect() {
    const listening = listen(LIBRARY_CHANGED, () => this.refresh());
    return () => {
      listening.then((stop) => stop());
    };
  }

  private start(query: LibraryQuery) {
    this.searches++;
    this.query = query;
    this.pages.clear();
    this.requested.clear();
    this.answered = false;
    this.load(0, 0);
  }

  private async fetch(query: LibraryQuery, page: number) {
    const search = this.searches;
    try {
      const found = await searchLibrary(query, page * PAGE_SIZE, PAGE_SIZE);
      if (search !== this.searches) return;
      this.pages.set(page, found.assets);
      this.total = found.total;
      this.excludedMatches = found.excludedMatches;
      this.indexing = found.indexing;
      this.answered = true;
      this.error = "";
    } catch (e) {
      if (search !== this.searches) return;
      this.requested.delete(page);
      this.error = String(e);
    }
  }
}
