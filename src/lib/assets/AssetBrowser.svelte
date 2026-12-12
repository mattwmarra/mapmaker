<script lang="ts">
  import { open } from "@tauri-apps/plugin-dialog";
  import { onMount } from "svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import AssetGrid from "./AssetGrid.svelte";
  import { filterAssets, folderList } from "./filter";
  import { selectAssets } from "./multiSelect";
  import {
    addLibrarySource,
    librarySources,
    removeLibrarySource,
    scanLibrarySource,
    type GroupMarks,
    type LibraryAsset,
    type Source,
  } from "./library";
  import { sourceFor, type Pick } from "./pick";

  interface Props {
    picked: Pick | null;
    onpick: (pick: Pick) => void;
    group: GroupMarks | null;
    ontogglemember: (path: string) => void;
  }

  let { picked, onpick, group, ontogglemember }: Props = $props();

  // Raw state, because proxying thousands of scan results buys nothing: the list is replaced, never edited.
  let sources = $state.raw<Source[]>([]);
  let assets = $state.raw<LibraryAsset[]>([]);
  let sourcePath = $state("");
  let folder = $state("");
  let query = $state("");
  let error = $state("");
  let anchor: string | null = null;

  const source = $derived(sources.find((s) => s.path === sourcePath));
  const folders = $derived(folderList(assets));
  const shown = $derived(filterAssets(assets, folder, query));
  // The selection is whatever is being placed, unless that is a group.
  const selected = $derived(picked && !picked.groupId ? picked.assets : []);
  const selectedPaths = $derived(new Set(selected.map((a) => a.path)));

  onMount(async () => {
    sources = await librarySources();
    sourcePath = sources[0]?.path ?? "";
  });

  $effect(() => {
    const path = sourcePath;
    assets = [];
    folder = "";
    error = "";
    if (!path) return;
    let stale = false;
    scanLibrarySource(path)
      .then((found) => {
        if (!stale) assets = found;
      })
      .catch((e) => (error = String(e)));
    return () => {
      stale = true;
    };
  });

  async function addFolder() {
    const path = await open({ directory: true, title: "Add asset folder" });
    if (!path) return;
    try {
      const before = new Set(sources.map((s) => s.path));
      sources = await addLibrarySource(path, 256);
      sourcePath = sources.find((s) => !before.has(s.path))?.path ?? sourcePath;
    } catch (e) {
      error = String(e);
    }
  }

  async function setPixelsPerCell(pixelsPerCell: number) {
    if (!source) return;
    sources = await addLibrarySource(source.path, pixelsPerCell);
    if (!picked) return;
    const resized = picked.assets.map((a) => ({ ...a, pixelsPerCell: sourceFor(a.path, sources)?.pixelsPerCell ?? a.pixelsPerCell }));
    onpick({ ...picked, assets: resized });
  }

  function pick(asset: LibraryAsset, event: MouseEvent) {
    if (!source) return;
    const order = shown.map((a) => a.path);
    const keys = { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey };
    const next = selectAssets(order, [...selectedPaths], anchor, asset.path, keys);
    anchor = next.anchor;
    // Assets already selected from another folder keep the size of their own folder.
    const pixelsPerCell = source.pixelsPerCell;
    const assets = next.selected.map((path) => selected.find((a) => a.path === path) ?? { path, pixelsPerCell, weight: 1 });
    onpick({ groupId: null, assets });
  }

  async function removeFolder() {
    sources = await removeLibrarySource(sourcePath);
    sourcePath = sources[0]?.path ?? "";
  }

  function folderLabel(path: string) {
    const parts = path.split("/");
    return "  ".repeat(parts.length - 1) + parts.at(-1);
  }
</script>

<aside>
  <header>
    <h2>Assets</h2>
    {#if selected.length > 0}
      <span class="selected" title="Ctrl+click or Shift+click to select more. Ctrl+G makes an asset group from the selection.">
        {selected.length} selected
      </span>
    {/if}
  </header>
  <div class="row">
    <select bind:value={sourcePath} disabled={sources.length === 0}>
      {#each sources as s (s.path)}
        <option value={s.path}>{s.path.split(/[\\/]/).at(-1)}</option>
      {:else}
        <option value="">No asset folders</option>
      {/each}
    </select>
    <button onclick={addFolder} title="Add asset folder">+</button>
    {#if source}
      <button onclick={removeFolder} title="Remove folder from library">−</button>
    {/if}
  </div>

  {#if source}
    <div class="row">
      <span class="label">Pixels per square</span>
      <NumberField value={source.pixelsPerCell} logarithmic min={1} max={2048} onchange={setPixelsPerCell} />
    </div>
    <div class="row">
      <select bind:value={folder}>
        <option value="">All folders</option>
        {#each folders as f (f)}
          <option value={f}>{folderLabel(f)}</option>
        {/each}
      </select>
    </div>
    <input class="search" type="search" placeholder="Search assets" bind:value={query} />
    <div class="count">{shown.length} of {assets.length}</div>
  {/if}

  {#if error}
    <p class="error">{error}</p>
  {/if}

  <AssetGrid
    assets={shown}
    {selectedPaths}
    onselect={pick}
    {group}
    ontogglemember={(asset) => ontogglemember(asset.path)}
  />
</aside>

<style>
  aside {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 6px;
    min-height: 0;
    padding: 8px;
    background: #24272e;
    color: #d6d8dc;
    font-size: 13px;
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
    font-size: 13px;
    font-weight: 600;
  }

  .selected {
    color: #d9a441;
    font-size: 12px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  select,
  input,
  button {
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
  }

  select {
    flex: 1;
    min-width: 0;
  }

  .label {
    flex: 1;
  }

  .search {
    width: 100%;
    box-sizing: border-box;
  }

  .count {
    opacity: 0.6;
    font-size: 12px;
  }

  .error {
    color: #e5806b;
    margin: 0;
  }
</style>
