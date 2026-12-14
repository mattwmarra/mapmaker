<script lang="ts">
  import { open } from "@tauri-apps/plugin-dialog";
  import { onMount } from "svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import AssetGrid from "./AssetGrid.svelte";
  import { filterAssets, folderCounts, folderList } from "./filter";
  import FolderTree from "./FolderTree.svelte";
  import { selectAssets } from "./multiSelect";
  import {
    addLibrarySource,
    librarySources,
    removeLibrarySource,
    scanLibrarySource,
    type AssetKind,
    type GroupMarks,
    type LibraryAsset,
    type Source,
  } from "./library";
  import { sourceFor, type Pick, type PickedAsset } from "./pick";

  interface Props {
    kind: AssetKind;
    // The kinds to offer as tabs, when there is a choice.
    kinds: { kind: AssetKind; label: string }[];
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

  let { kind, kinds, onkind, picked, onpick, choice, onchoose, group, ontogglemember, scale, onscale }: Props = $props();

  let showFolderSettings = $state(false);

  // Raw state, because proxying thousands of scan results buys nothing: the list is replaced, never edited.
  let sources = $state.raw<Source[]>([]);
  let assets = $state.raw<LibraryAsset[]>([]);
  let sourcePath = $state("");
  let folder = $state("");
  let query = $state("");
  let error = $state("");
  let anchor: string | null = null;

  const source = $derived(sources.find((s) => s.path === sourcePath));
  const listed = $derived(assets.filter((a) => a.category === kind));
  const folders = $derived(folderList(listed));
  const counts = $derived(folderCounts(listed));
  const shown = $derived(filterAssets(listed, folder, query));
  // The selection is whatever is being placed, unless that is a group.
  const selected = $derived(kind !== "objects" ? (choice ? [choice] : []) : picked && !picked.groupId ? picked.assets : []);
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

  const sourceName = (path: string) => path.split(/[\\/]/).at(-1) ?? path;

  const packFilters = [{ name: "DungeonDraft pack", extensions: ["dungeondraft_pack"] }];

  // DungeonDraft packs are drawn at 256 pixels per square, which is also the usual size for asset folders.
  async function addSource(path: string | null) {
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
    if (choice) onchoose({ ...choice, pixelsPerCell: sourceFor(choice.path, sources)?.pixelsPerCell ?? choice.pixelsPerCell });
    if (!picked) return;
    const resized = picked.assets.map((a) => ({ ...a, pixelsPerCell: sourceFor(a.path, sources)?.pixelsPerCell ?? a.pixelsPerCell }));
    onpick({ ...picked, assets: resized });
  }

  function pick(asset: LibraryAsset, event: MouseEvent) {
    if (!source) return;
    if (kind !== "objects") return onchoose({ path: asset.path, pixelsPerCell: source.pixelsPerCell, weight: 1 });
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
  {#if kinds.length > 1}
    <div class="kinds" role="tablist">
      {#each kinds as k (k.kind)}
        <button role="tab" class:on={k.kind === kind} aria-selected={k.kind === kind} onclick={() => onkind(k.kind)}>
          {k.label}
        </button>
      {/each}
    </div>
  {/if}
  <div class="row">
    <select bind:value={sourcePath} disabled={sources.length === 0}>
      {#each sources as s (s.path)}
        <option value={s.path}>{sourceName(s.path)}</option>
      {:else}
        <option value="">No asset folders</option>
      {/each}
    </select>
    <button onclick={async () => addSource(await open({ directory: true, title: "Add asset folder" }))} title="Add asset folder">
      +
    </button>
    <button
      class="pack"
      onclick={async () => addSource(await open({ title: "Add DungeonDraft pack", filters: packFilters }))}
      title="Add DungeonDraft pack"
    >
      <svg viewBox="0 0 16 16">
        <path d="M2.5 5 8 2.5 13.5 5v6L8 13.5 2.5 11Z" />
        <path d="M2.5 5 8 7.5 13.5 5M8 7.5v6" />
      </svg>
    </button>
    {#if source}
      <button
        class="gear"
        class:open={showFolderSettings}
        onclick={() => (showFolderSettings = !showFolderSettings)}
        title="Folder settings"
        aria-expanded={showFolderSettings}
      >
        <svg viewBox="0 0 16 16">
          <circle cx="8" cy="8" r="2.2" />
          <path
            d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"
          />
        </svg>
      </button>
      <button onclick={removeFolder} title="Remove folder from library">−</button>
    {/if}
  </div>

  {#if source && showFolderSettings}
    <div class="folder-settings">
      <div class="row">
        <span class="label">Drawn at</span>
        <NumberField value={source.pixelsPerCell} logarithmic min={1} max={2048} onchange={setPixelsPerCell} />
        <span class="unit">px per square</span>
      </div>
      <p class="hint">How many pixels of this folder's images cover one map square. Set it once per asset pack.</p>
    </div>
  {/if}

  {#if source}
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
      <FolderTree {folders} {counts} total={listed.length} rootName={sourceName(source.path)} bind:folder />
    {/key}
    <input class="search" type="search" placeholder={`Search ${kinds.find((k) => k.kind === kind)?.label.toLowerCase() ?? "assets"}`} bind:value={query} />
    <div class="count">{shown.length} of {listed.length}</div>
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
  .kinds {
    display: flex;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 5px;
  }

  .kinds button {
    flex: 1;
    height: 24px;
    background: none;
    border: none;
    border-radius: 4px;
    color: inherit;
    font: inherit;
  }

  .kinds button.on {
    background: #d9a441;
    color: #1b1d22;
  }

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

  .unit {
    opacity: 0.6;
  }

  .gear,
  .pack {
    display: grid;
    place-items: center;
    width: 30px;
    height: 28px;
    padding: 0;
  }

  .gear.open {
    border-color: #d9a441;
  }

  .gear svg,
  .pack svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.3;
    stroke-linecap: round;
  }

  .folder-settings {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 6px;
    background: #1f2227;
    border: 1px solid #33363e;
    border-radius: 4px;
  }

  .hint {
    margin: 0;
    font-size: 12px;
    opacity: 0.55;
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
