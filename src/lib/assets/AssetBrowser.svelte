<script lang="ts">
  import { untrack } from "svelte";
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import { editTraits } from "$lib/traits/editingTraits.svelte";
  import ContextMenu from "$lib/ui/ContextMenu.svelte";
  import type { MenuEntry } from "$lib/ui/menu";
  import NumberField from "$lib/ui/NumberField.svelte";
  import AssetGrid from "./AssetGrid.svelte";
  import { filterAssets, folderCounts, folderList, sortByName } from "./filter";
  import FolderTree from "./FolderTree.svelte";
  import { selectAssets } from "./multiSelect";
  import {
    addLibrarySource,
    isPack,
    scanLibrarySource,
    setFolderKind,
    type AssetKind,
    type GroupMarks,
    type LibraryAsset,
    type Source,
  } from "./library";
  import { sourceFor, type Pick, type PickedAsset } from "./pick";
  import { recentAssets, sortedAssets } from "./recent.svelte";
  import SortToggle from "./SortToggle.svelte";
  import SourceBar from "./SourceBar.svelte";
  import { inTab, type AssetTab } from "./tabs";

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
  }

  let { kind, tabs, onkind, picked, onpick, choice, onchoose, group, ontogglemember, scale, onscale }: Props = $props();

  // Raw state, because proxying thousands of scan results buys nothing: the list is replaced, never edited.
  let sources = $state.raw<Source[]>([]);
  let assets = $state.raw<LibraryAsset[]>([]);
  let scanning = $state(false);
  let sourcePath = $state("");
  let folder = $state("");
  let query = $state("");
  let error = $state("");
  let anchor: string | null = null;
  let assetMenu = $state<{ x: number; y: number; entries: MenuEntry[] } | null>(null);
  // Each kind of art keeps its own folder and search: one tab's folders are missing from another, and a search for
  // barrels finds no textures.
  const browsed: Partial<Record<AssetKind, { folder: string; query: string }>> = {};
  let browsedKind = untrack(() => kind);

  const source = $derived(sources.find((s) => s.path === sourcePath));
  const tab = $derived(tabs.find((t) => t.kind === kind));
  const listed = $derived(tab ? sortByName(inTab(assets, tab)) : []);
  // Each kind in a pack starts its folders afresh, so only the current kind's belong together. A plain folder shows
  // all of its folders, so one sorted as the wrong kind can still be right-clicked.
  const folders = $derived(folderList(isPack(sourcePath) ? listed : assets));
  const counts = $derived(folderCounts(listed));
  const sorted = sortedAssets(() => ({ kind, categories: tab?.categories ?? [], assets: listed }));
  // Recent assets from other sources have no place in this source's folders.
  const inFolder = $derived(folder && source ? sorted().filter((a) => sourceFor(a.path, [source])) : sorted());
  const shown = $derived(filterAssets(inFolder, folder, query));
  // The selection is whatever is being placed, unless that is a group.
  const selected = $derived(kind !== "objects" ? (choice ? [choice] : []) : picked && !picked.groupId ? picked.assets : []);
  const selectedPaths = $derived(new Set(selected.map((a) => a.path)));

  $effect.pre(() => {
    const next = kind;
    untrack(() => {
      if (next === browsedKind) return;
      browsed[browsedKind] = { folder, query };
      ({ folder, query } = browsed[next] ?? { folder: "", query: "" });
      browsedKind = next;
    });
  });

  $effect(() => {
    const path = sourcePath;
    assets = [];
    folder = "";
    for (const kind of Object.keys(browsed) as AssetKind[]) delete browsed[kind];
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

  const sourceName = (path: string) => path.split(/[\\/]/).at(-1) ?? path;

  async function setPixelsPerCell(pixelsPerCell: number) {
    if (!source) return;
    sources = await addLibrarySource(source.path, pixelsPerCell);
    if (choice) onchoose({ ...choice, pixelsPerCell: sourceFor(choice.path, sources)?.pixelsPerCell ?? choice.pixelsPerCell });
    if (!picked) return;
    const resized = picked.assets.map((a) => ({ ...a, pixelsPerCell: sourceFor(a.path, sources)?.pixelsPerCell ?? a.pixelsPerCell }));
    onpick({ ...picked, assets: resized });
  }

  function pick(asset: LibraryAsset, event: MouseEvent) {
    if (!source) return;
    // A recent asset from another source, like one already selected from another folder, keeps its own folder's size.
    const pixelsPerCell = (path: string) => sourceFor(path, sources)?.pixelsPerCell ?? source.pixelsPerCell;
    if (kind !== "objects") {
      recentAssets.use(kind, [asset.path]);
      return onchoose({ path: asset.path, pixelsPerCell: pixelsPerCell(asset.path), weight: 1 });
    }
    const order = shown.map((a) => a.path);
    const keys = { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey };
    const next = selectAssets(order, [...selectedPaths], anchor, asset.path, keys);
    anchor = next.anchor;
    recentAssets.use(kind, next.selected.filter((path) => !selectedPaths.has(path)));
    const assets = next.selected.map(
      (path) => selected.find((a) => a.path === path) ?? { path, pixelsPerCell: pixelsPerCell(path), weight: 1 },
    );
    onpick({ groupId: null, assets });
  }

  const folderKinds: { kind: AssetKind | null; label: string }[] = [
    { kind: null, label: "Auto" },
    { kind: "objects", label: "Objects" },
    { kind: "patterns", label: "Patterns" },
    { kind: "paths", label: "Paths" },
    { kind: "walls", label: "Walls" },
    { kind: "doors", label: "Doors" },
    { kind: "windows", label: "Windows" },
  ];

  function folderMenu(f: string): MenuEntry[] {
    const current = source?.folderKinds[f] ?? null;
    const choices = folderKinds.map(({ kind, label }) => ({
      label,
      checked: current === kind,
      action: () => treatFolderAs(f, kind),
    }));
    const traits = {
      label: "Set Traits…",
      action: () => editTraits(f || sourceName(sourcePath), filterAssets(listed, f, "").map((a) => a.path)),
    };
    // A pack sorts its own images by kind.
    if (isPack(sourcePath)) return [traits];
    return [traits, "separator", { label: "Treat Folder As", disabled: true, action: () => {} }, ...choices];
  }

  // Right-clicking a selected asset acts on the whole selection, the way a file manager does.
  function openAssetMenu(asset: LibraryAsset, event: MouseEvent) {
    const paths = selectedPaths.has(asset.path) ? [...selectedPaths] : [asset.path];
    const title = paths.length === 1 ? asset.name : `${paths.length} assets`;
    const entries = [{ label: "Set Traits…", action: () => editTraits(title, paths) }];
    assetMenu = { x: event.clientX, y: event.clientY, entries };
  }

  // Images are sorted by kind while scanning, so the source is scanned again to take the new kind in.
  async function treatFolderAs(f: string, folderKind: AssetKind | null) {
    const path = sourcePath;
    try {
      sources = await setFolderKind(path, f, folderKind);
      const found = await scanLibrarySource(path);
      if (sourcePath === path) assets = found;
    } catch (e) {
      error = String(e);
    }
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
  <SourceBar bind:sources bind:sourcePath onpixelspercell={setPixelsPerCell} onerror={(e) => (error = e)} />

  {#if !tab}
    <p class="hint">Sight walls use no art from the library.</p>
  {:else if source}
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
    {#key source.path}
      <FolderTree
        {folders}
        {counts}
        total={listed.length}
        rootName={sourceName(source.path)}
        bind:folder
        menu={folderMenu}
      />
    {/key}
    <div class="row">
      <input class="search" type="search" placeholder={`Search ${tab.label.toLowerCase()}`} bind:value={query} />
      <SortToggle />
    </div>
    <!-- A large pack takes a while to read the first time after the app starts. -->
    <div class="count">{scanning ? "Scanning…" : `${shown.length} of ${sorted().length}`}</div>
    {#if !scanning && listed.length === 0}
      <p class="hint">
        {#if isPack(source.path)}
          No {tab.label.toLowerCase()} in this pack.
        {:else}
          No {tab.label.toLowerCase()} in this folder. Right-click a folder above to choose what it holds.
        {/if}
      </p>
    {/if}
  {/if}

  {#if error}
    <p class="error">{error}</p>
  {/if}

  {#if tab}
    <AssetGrid
      assets={shown}
      {selectedPaths}
      onselect={pick}
      {group}
      ontogglemember={(asset) => ontogglemember(asset.path)}
      onmenu={openAssetMenu}
    />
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

  .count {
    opacity: 0.6;
    font-size: 12px;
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
