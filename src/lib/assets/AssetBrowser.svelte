<script lang="ts">
  import NumberField from "$lib/ui/NumberField.svelte";
  import AssetGrid from "./AssetGrid.svelte";
  import { filterAssets, folderCounts, folderList } from "./filter";
  import FolderTree from "./FolderTree.svelte";
  import { selectAssets } from "./multiSelect";
  import { addLibrarySource, scanLibrarySource, type AssetKind, type GroupMarks, type LibraryAsset, type Source } from "./library";
  import { sourceFor, type Pick, type PickedAsset } from "./pick";
  import SourceBar from "./SourceBar.svelte";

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
  <SourceBar bind:sources bind:sourcePath onpixelspercell={setPixelsPerCell} onerror={(e) => (error = e)} />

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

  input {
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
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
