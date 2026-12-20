<script module lang="ts">
  // The window opens on the source last picked from, which is usually where the next pick is too.
  let lastSourcePath = "";
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import AssetGrid from "./AssetGrid.svelte";
  import { filterAssets, sortByName } from "./filter";
  import { librarySources, scanLibrarySource, type LibraryAsset, type Source } from "./library";
  import { sourceFor, type PickedAsset } from "./pick";
  import { recentAssets, sortedAssets } from "./recent.svelte";
  import SortToggle from "./SortToggle.svelte";
  import { inTab, type AssetTab } from "./tabs";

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
  let width = $state(0);
  let height = $state(0);
  let sources = $state.raw<Source[]>([]);
  let assets = $state.raw<LibraryAsset[]>([]);
  let sourcePath = $state("");
  let query = $state("");
  let error = $state("");
  let scanning = $state(false);

  // Kept inside the window, the way a context menu is.
  const left = $derived(Math.max(0, Math.min(x, window.innerWidth - width)));
  const top = $derived(Math.max(0, Math.min(y, window.innerHeight - height)));
  const listed = $derived(sortByName(inTab(assets, tab)));
  const sorted = sortedAssets(() => ({ kind: tab.kind, categories: tab.categories, assets: listed }));
  const shown = $derived(filterAssets(sorted(), "", query));
  const sourceName = (path: string) => path.split(/[\\/]/).at(-1) ?? path;

  onMount(async () => {
    search.focus();
    sources = await librarySources();
    sourcePath = (sources.find((s) => s.path === lastSourcePath) ?? sources[0])?.path ?? "";
  });

  $effect(() => {
    const path = sourcePath;
    assets = [];
    error = "";
    if (!path) return;
    let stale = false;
    scanning = true;
    scanLibrarySource(path)
      .then((found) => {
        if (!stale) assets = found;
      })
      .catch((e) => (error = String(e)))
      .finally(() => {
        if (!stale) scanning = false;
      });
    return () => {
      stale = true;
    };
  });

  // A recent asset can come from another source than the one showing, and keeps that source's size.
  function choose(asset: LibraryAsset) {
    const source = sourceFor(asset.path, sources);
    if (!source) return;
    lastSourcePath = sourcePath;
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
    <select bind:value={sourcePath} disabled={sources.length === 0}>
      {#each sources as s (s.path)}
        <option value={s.path}>{sourceName(s.path)}</option>
      {:else}
        <option value="">No asset folders</option>
      {/each}
    </select>
    <input class="search" type="search" placeholder="Search" bind:this={search} bind:value={query} />
    <SortToggle />
  </div>
  {#if error}
    <p class="error">{error}</p>
  {:else if scanning}
    <p class="hint">Scanning {sourceName(sourcePath)}…</p>
  {:else if assets.length > 0 && listed.length === 0}
    <p class="hint">No {tab.label.toLowerCase()} here. Try another source.</p>
  {/if}
  <AssetGrid assets={shown} selectedPaths={new Set()} onselect={choose} group={null} ontogglemember={() => {}} />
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

  select,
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
