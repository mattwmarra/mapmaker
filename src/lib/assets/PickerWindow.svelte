<script lang="ts">
  import { onMount } from "svelte";
  import AssetGrid from "./AssetGrid.svelte";
  import { librarySources, type FoundAsset, type Source } from "./library";
  import { libraryQuery, LibraryResults } from "./libraryResults.svelte";
  import { sourceFor, type PickedAsset } from "./pick";
  import { recentAssets } from "./recent.svelte";
  import SortToggle from "./SortToggle.svelte";
  import type { AssetTab } from "./tabs";

  interface Props {
    x: number;
    y: number;
    tab: AssetTab;
    message: string;
    onchoose: (asset: PickedAsset) => void;
    onclose: () => void;
  }

  let { x, y, tab, message, onchoose, onclose }: Props = $props();

  let panel: HTMLDivElement;
  let search: HTMLInputElement;
  let grid = $state<AssetGrid>();
  let width = $state(0);
  let height = $state(0);
  let sources = $state.raw<Source[]>([]);
  let text = $state("");
  const results = new LibraryResults();

  // Kept inside the window, the way a context menu is.
  const left = $derived(Math.max(0, Math.min(x, window.innerWidth - width)));
  const top = $derived(Math.max(0, Math.min(y, window.innerHeight - height)));
  // Every image, not one per family, since a picker is for choosing the exact texture or wall.
  const query = $derived(libraryQuery(tab, text, null, false));

  $effect(() => results.search(query));

  onMount(() => {
    search.focus();
    recentAssets.load();
    librarySources().then((found) => (sources = found));
    return results.connect();
  });

  function choose(asset: FoundAsset) {
    const source = sourceFor(asset.path, sources);
    if (!source) return;
    recentAssets.use(tab.kind, [asset.path]);
    // Chosen before closing, since callers read what the picker was opened for from the state closing clears.
    onchoose({ path: asset.path, pixelsPerCell: source.pixelsPerCell, weight: 1 });
    onclose();
  }

  function onPointerDown(event: PointerEvent) {
    if (!panel.contains(event.target as Node)) onclose();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    onclose();
  }

  function onSearchKey(event: KeyboardEvent) {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    grid?.focus();
  }

  // Caught on the way down, so Esc closes the window without the page also acting on it.
  $effect(() => {
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  });
</script>

<svelte:window onblur={onclose} />

<div
  class="picker"
  role="dialog"
  aria-label={message}
  bind:this={panel}
  bind:clientWidth={width}
  bind:clientHeight={height}
  style:left="{left}px"
  style:top="{top}px"
>
  <p class="message">{message}</p>
  <div class="row">
    <input
      class="search"
      type="search"
      placeholder={`Search ${tab.label.toLowerCase()}`}
      bind:this={search}
      bind:value={text}
      onkeydown={onSearchKey}
    />
    <SortToggle searching={query.query !== ""} />
  </div>
  {#if results.error}
    <p class="error">{results.error}</p>
  {:else if results.indexing}
    <p class="hint">Indexing the library…</p>
  {:else if results.answered && results.total === 0}
    <p class="hint">No {tab.label.toLowerCase()} {query.query ? "match" : "in the library"}.</p>
  {/if}
  {#key results.query}
    <AssetGrid
      bind:this={grid}
      list={results}
      selectedPaths={new Set()}
      onselect={choose}
      group={null}
      ontogglemember={() => {}}
    />
  {/key}
</div>

<style>
  .picker {
    position: fixed;
    z-index: 20;
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 360px;
    height: 420px;
    padding: 8px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
    color: var(--text);
    font-size: 12px;
    box-sizing: border-box;
  }

  .message {
    margin: 0;
    color: var(--accent);
  }

  .row {
    display: flex;
    gap: 6px;
  }

  .search {
    flex: 1;
    min-width: 0;
    padding: 3px 6px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  .hint {
    margin: 0;
    font-size: 12px;
    opacity: 0.55;
  }

  .error {
    margin: 0;
    color: #e06c6c;
  }
</style>
