<script lang="ts">
  import { listen } from "@tauri-apps/api/event";
  import { onMount, untrack } from "svelte";
  import { actions } from "$lib/actions/actions.svelte";
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import { editTraits } from "$lib/traits/editingTraits.svelte";
  import ContextMenu from "$lib/ui/ContextMenu.svelte";
  import type { MenuEntry } from "$lib/ui/menu";
  import NumberField from "$lib/ui/NumberField.svelte";
  import AssetGrid from "./AssetGrid.svelte";
  import { familyRun, resultIndex, withFamily, type Family } from "./family";
  import { scopeLabel, type Scope } from "./folders";
  import FolderTree from "./FolderTree.svelte";
  import {
    assetVariants,
    LIBRARY_CHANGED,
    libraryRange,
    librarySources,
    type AssetKind,
    type FoundAsset,
    type GroupMarks,
    type Source,
  } from "./library";
  import { libraryQuery, LibraryResults } from "./libraryResults.svelte";
  import { selectAssets } from "./multiSelect";
  import { sourceFor, type Pick, type PickedAsset } from "./pick";
  import { recentAssets } from "./recent.svelte";
  import { searchAssetsAction } from "./searchAction";
  import SearchSummary from "./SearchSummary.svelte";
  import SortToggle from "./SortToggle.svelte";
  import type { AssetTab } from "./tabs";

  interface Props {
    kind: AssetKind;
    // The kinds of art the current tool can use; more than one shows as tabs.
    tabs: AssetTab[];
    onkind: (kind: AssetKind) => void;
    picked: Pick | null;
    onpick: (pick: Pick) => void;
    // The one asset chosen of any kind other than objects, such as a floor pattern or a wall.
    choice: PickedAsset | null;
    onchoose: (asset: PickedAsset) => void;
    group: GroupMarks | null;
    ontogglemember: (path: string) => void;
    scale: number;
    onscale: (scale: number) => void;
    onmanage: () => void;
  }

  let { kind, tabs, onkind, picked, onpick, choice, onchoose, group, ontogglemember, scale, onscale, onmanage }: Props =
    $props();

  let sources = $state.raw<Source[]>([]);
  let scope = $state.raw<Scope | null>(null);
  let text = $state("");
  let collapse = $state(true);
  let family = $state.raw<Family | null>(null);
  let error = $state("");
  let search = $state<HTMLInputElement>();
  let grid = $state<AssetGrid>();
  let anchor: { path: string; index: number } | null = null;
  let assetMenu = $state<{ x: number; y: number; entries: MenuEntry[] } | null>(null);
  const results = new LibraryResults();
  // Each kind of art keeps its own folder and search: one tab's folders are missing from another, and a search for
  // barrels finds no textures.
  const browsed: Partial<Record<AssetKind, { scope: Scope | null; text: string }>> = {};
  let browsedKind = untrack(() => kind);

  const tab = $derived(tabs.find((t) => t.kind === kind));
  const query = $derived(tab ? libraryQuery(tab, text, scope, collapse) : null);
  const list = $derived(withFamily(results, family));
  // The selection is whatever is being placed, unless that is a group.
  const selected = $derived(kind !== "objects" ? (choice ? [choice] : []) : picked && !picked.groupId ? picked.assets : []);
  const selectedPaths = $derived(new Set(selected.map((a) => a.path)));

  $effect.pre(() => {
    const next = kind;
    untrack(() => {
      if (next === browsedKind) return;
      browsed[browsedKind] = { scope, text };
      ({ scope, text } = browsed[next] ?? { scope: null, text: "" });
      browsedKind = next;
    });
  });

  // A family's place and the anchor of a Shift+click belong to the results they were found in.
  $effect(() => {
    if (!query) return;
    const next = query;
    untrack(() => results.search(next));
    family = null;
    anchor = null;
  });

  onMount(() => {
    recentAssets.load();
    loadSources();
    const disconnect = results.connect();
    const listening = listen(LIBRARY_CHANGED, loadSources);
    const unregister = actions.register([searchAssetsAction(() => search)]);
    return () => {
      disconnect();
      listening.then((stop) => stop());
      unregister();
    };
  });

  async function loadSources() {
    sources = await librarySources();
  }

  const pixelsPerCell = (path: string) => sourceFor(path, sources)?.pixelsPerCell;

  async function pick(asset: FoundAsset, index: number, event: MouseEvent | KeyboardEvent) {
    if (event.altKey && (asset.variants > 1 || family?.index === index)) return toggleFamily(index);
    if (kind !== "objects") {
      const size = pixelsPerCell(asset.path);
      if (!size) return;
      recentAssets.use(kind, [asset.path]);
      return onchoose({ path: asset.path, pixelsPerCell: size, weight: 1 });
    }
    const keys = { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey };
    const order = keys.shift && anchor ? await runFrom(anchor.index, index) : [asset.path];
    const next = selectAssets(order, [...selectedPaths], anchor?.path ?? null, asset.path, keys);
    if (next.anchor !== anchor?.path) anchor = { path: asset.path, index };
    recentAssets.use(kind, next.selected.filter((path) => !selectedPaths.has(path)));
    const assets = next.selected.flatMap((path) => {
      const kept = selected.find((a) => a.path === path);
      const size = pixelsPerCell(path);
      return kept ? [kept] : size ? [{ path, pixelsPerCell: size, weight: 1 }] : [];
    });
    onpick({ groupId: null, assets });
  }

  // The library lists the run, since most of it can be on pages that never loaded.
  async function runFrom(from: number, to: number) {
    const first = Math.min(from, to);
    const last = Math.max(from, to);
    const start = results.at(resultIndex(family, first));
    const end = results.at(resultIndex(family, last));
    if (!start || !end || !results.query) return [];
    return familyRun(await libraryRange(results.query, start.path, end.path), family, first, last);
  }

  // One family opens at a time, so opening another folds the first.
  async function toggleFamily(index: number) {
    anchor = null;
    if (family?.index === index) {
      family = null;
      return;
    }
    const at = resultIndex(family, index);
    const representative = results.at(at);
    if (!tab || !representative) return;
    try {
      const variants = await assetVariants(representative.path, tab.categories);
      family = { index: at, path: representative.path, variants };
    } catch (e) {
      error = String(e);
    }
  }

  // Right-clicking a selected asset acts on the whole selection, the way a file manager does.
  function openAssetMenu(asset: FoundAsset, event: MouseEvent) {
    const paths = selectedPaths.has(asset.path) ? [...selectedPaths] : [asset.path];
    const title = paths.length === 1 ? asset.name : `${paths.length} assets`;
    const entries = [{ label: "Set Traits…", action: () => editTraits(title, paths) }];
    assetMenu = { x: event.clientX, y: event.clientY, entries };
  }

  function onSearchKey(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    if (event.key === "Escape") event.currentTarget.blur();
    else if (event.key === "ArrowDown") grid?.focus();
    else return;
    event.preventDefault();
  }
</script>

<aside>
  <header>
    <h2>Assets</h2>
    {#if selected.length > 0}
      <span class="selected" title={`Ctrl+click or Shift+click to select more. ${hotkeys.label("assets.group")} makes an asset group from the selection.`}>
        {selected.length} selected
      </span>
    {/if}
  </header>
  {#if tabs.length > 1}
    <div class="kinds" role="tablist">
      {#each tabs as t (t.kind)}
        <button role="tab" class:on={t.kind === kind} aria-selected={t.kind === kind} onclick={() => onkind(t.kind)}>
          {t.label}
        </button>
      {/each}
    </div>
  {/if}

  {#if !tab || !query}
    <p class="hint">Sight walls use no art from the library.</p>
  {:else}
    <div class="row">
      <span class="label">Scale</span>
      <NumberField
        value={Math.round(scale * 100)}
        min={5}
        max={1000}
        logarithmic
        onchange={(percent) => onscale(percent / 100)}
      />
      <span class="unit">%</span>
    </div>
    <FolderTree
      {tab}
      bind:sources
      {scope}
      onscope={(s) => (scope = s)}
      onexclude={() => results.refresh()}
      {onmanage}
      onerror={(e) => (error = e)}
    />
    <div class="row">
      <input
        class="search"
        type="search"
        placeholder={hotkeys.title(`Search ${tab.label.toLowerCase()}`, "assets.search")}
        bind:this={search}
        bind:value={text}
        onkeydown={onSearchKey}
      />
      <SortToggle searching={query.query !== ""} />
    </div>
    {#if scope}
      <button class="scope" title="Search the whole library" onclick={() => (scope = null)}>
        in {scopeLabel(scope)} <span aria-hidden="true">×</span>
      </button>
    {/if}
    <SearchSummary
      {results}
      {query}
      {tab}
      {sources}
      {scope}
      bind:collapse
      onscope={(s) => (scope = s)}
      {onmanage}
    />
  {/if}

  {#if error || results.error}
    <p class="error">{error || results.error}</p>
  {/if}

  {#if tab}
    {#key results.query}
      <AssetGrid
        bind:this={grid}
        {list}
        {selectedPaths}
        onselect={pick}
        {group}
        ontogglemember={(asset) => ontogglemember(asset.path)}
        onmenu={openAssetMenu}
        {family}
        onfamily={toggleFamily}
      />
    {/key}
  {/if}
</aside>

{#if assetMenu}
  <ContextMenu {...assetMenu} onclose={() => (assetMenu = null)} />
{/if}

<style>
  .kinds {
    display: flex;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  .kinds button {
    flex: 1;
    height: 24px;
    background: none;
    border: none;
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  .kinds button.on {
    background: var(--bg-active);
    color: var(--text-strong);
  }

  aside {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 6px;
    min-height: 0;
    padding: 8px;
    background: var(--bg-panel);
    color: var(--text);
    font-size: 12px;
    box-sizing: border-box;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 24px;
  }

  h2 {
    margin: 0;
    color: var(--text-strong);
    font-size: 11px;
    font-weight: 600;
  }

  .selected {
    color: var(--accent);
    font-size: 12px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  input {
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
  }

  .label {
    flex: 1;
  }

  .unit {
    opacity: 0.6;
  }

  .search {
    flex: 1;
    min-width: 0;
  }

  .scope {
    align-self: flex-start;
    max-width: 100%;
    padding: 2px 8px;
    overflow: hidden;
    background: var(--bg-raised);
    border: 1px solid var(--border);
    border-radius: 10px;
    color: inherit;
    font: inherit;
    text-overflow: ellipsis;
  }

  .scope:hover {
    border-color: var(--border-strong);
  }

  .hint {
    margin: 0;
    font-size: 12px;
    opacity: 0.55;
  }

  .error {
    color: #e5806b;
    margin: 0;
  }
</style>
