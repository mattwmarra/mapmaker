import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { searchLibrary, type FoundAsset, type LibraryPage, type LibraryQuery } from "./library";
import { libraryQuery, LibraryResults, PAGE_SIZE, pagesIn } from "./libraryResults.svelte";
import { recentAssets } from "./recent.svelte";
import { objectsTab, texturesTab } from "./tabs";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => {}), convertFileSrc: (path: string) => path }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));
vi.mock("./library", async (original) => ({ ...(await original()), searchLibrary: vi.fn() }));

const search = vi.mocked(searchLibrary);

function found(name: string): FoundAsset {
  return { path: `C:/lib/${name}.png`, name, folder: "", category: "objects", source: "C:/lib", size: null, variants: 1 };
}

const page = (total: number, names: string[]): LibraryPage => ({
  total,
  assets: names.map(found),
  excludedMatches: 0,
  indexing: false,
});

const query = (words: string, change: Partial<LibraryQuery> = {}): LibraryQuery => ({
  ...libraryQuery(objectsTab, words, null, true),
  ...change,
});

// Each call to the library waits until the test answers it.
function answerable() {
  const answers: ((page: LibraryPage) => void)[] = [];
  search.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  return answers;
}

const offsets = () => search.mock.calls.map(([, offset]) => offset);

beforeEach(() => {
  search.mockReset();
});

describe("pagesIn", () => {
  it("lists every page the range touches", () => {
    expect(pagesIn(0, 0)).toEqual([0]);
    expect(pagesIn(PAGE_SIZE - 1, PAGE_SIZE)).toEqual([0, 1]);
    expect(pagesIn(PAGE_SIZE * 2 + 5, PAGE_SIZE * 4)).toEqual([2, 3, 4]);
  });
});

describe("libraryQuery", () => {
  afterEach(() => {
    recentAssets.relevance = true;
    recentAssets.sort = "name";
  });

  it("searches the whole library for the tab's categories when no folder is chosen", () => {
    const sent = libraryQuery(texturesTab, "  mud ", null, false);

    expect(sent).toMatchObject({ categories: ["patterns", "terrain"], query: "mud", source: null, folder: null });
  });

  it("ranks a search by relevance and browsing by the saved sort", () => {
    expect(libraryQuery(objectsTab, "barrel", null, true).sort).toBe("relevance");
    expect(libraryQuery(objectsTab, "", null, true).sort).toBe("name");
  });

  it("keeps the saved sort while searching once relevance is turned off", () => {
    recentAssets.relevance = false;
    recentAssets.sort = "recent";

    expect(libraryQuery(objectsTab, "barrel", null, true).sort).toBe("recent");
  });

  it("sends the recently used paths only for the recent sort", () => {
    recentAssets.use("objects", ["C:/lib/barrel.png"]);

    expect(libraryQuery(objectsTab, "", null, true).recent).toEqual([]);
    recentAssets.sort = "recent";
    expect(libraryQuery(objectsTab, "", null, true).recent).toEqual(["C:/lib/barrel.png"]);
  });

  it("scopes to a source and a folder inside it", () => {
    const sent = libraryQuery(objectsTab, "", { source: "D:/packs/FA.dungeondraft_pack", folder: "Flora" }, true);

    expect(sent).toMatchObject({ source: "D:/packs/FA.dungeondraft_pack", folder: "Flora" });
  });
});

describe("LibraryResults", () => {
  afterEach(() => vi.useRealTimers());

  it("fetches the first page when a search starts", async () => {
    search.mockResolvedValue(page(2, ["Barrel", "Crate"]));
    const results = new LibraryResults();

    results.search(query("barrel"));
    await vi.waitFor(() => expect(results.answered).toBe(true));

    expect(results.total).toBe(2);
    expect(results.at(1)?.name).toBe("Crate");
    expect(results.at(2)).toBeUndefined();
  });

  it("fetches each page once, as the grid scrolls to it", () => {
    answerable();
    const results = new LibraryResults();

    results.search(query(""));
    results.load(0, PAGE_SIZE + 10);
    results.load(PAGE_SIZE, PAGE_SIZE * 2);

    expect(offsets()).toEqual([0, PAGE_SIZE, PAGE_SIZE * 2]);
  });

  it("waits for typing to pause before searching again", () => {
    vi.useFakeTimers();
    answerable();
    const results = new LibraryResults();
    results.search(query("bar"));

    results.search(query("barr"));
    results.search(query("barre"));
    expect(search).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(200);
    expect(search).toHaveBeenCalledTimes(2);
    expect(search.mock.calls[1][0].query).toBe("barre");
  });

  it("searches straight away when the folder changes", () => {
    answerable();
    const results = new LibraryResults();
    results.search(query("barrel"));

    results.search(query("barrel", { source: "C:/lib", folder: "Kegs" }));

    expect(search).toHaveBeenCalledTimes(2);
  });

  it("drops a page that comes back after a newer search started", async () => {
    const answers = answerable();
    const results = new LibraryResults();
    results.search(query("barrel"));
    results.search(query("barrel", { collapse: false }));

    answers[1](page(1, ["Crate"]));
    answers[0](page(1, ["Barrel"]));
    await vi.waitFor(() => expect(results.answered).toBe(true));

    expect(results.at(0)?.name).toBe("Crate");
  });

  it("keeps the old results on screen while the library changes under them", async () => {
    const answers = answerable();
    const results = new LibraryResults();
    results.search(query(""));
    answers[0](page(1, ["Barrel"]));
    await vi.waitFor(() => expect(results.answered).toBe(true));

    results.refresh();
    expect(results.at(0)?.name).toBe("Barrel");

    answers[1](page(2, ["Anvil", "Barrel"]));
    await vi.waitFor(() => expect(results.total).toBe(2));
    expect(results.at(0)?.name).toBe("Anvil");
  });
});
