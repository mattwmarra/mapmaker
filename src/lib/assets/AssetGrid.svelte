<script lang="ts">
  import { visibleRows } from "./grid";
  import { thumbnailUrl, type LibraryAsset } from "./library";

  interface Props {
    assets: LibraryAsset[];
    selectedPath: string | null;
    onselect: (asset: LibraryAsset) => void;
  }

  let { assets, selectedPath, onselect }: Props = $props();

  const cell = 84;
  let width = $state(0);
  let height = $state(0);
  let scrollTop = $state(0);

  const columns = $derived(Math.max(1, Math.floor(width / cell)));
  const rowCount = $derived(Math.ceil(assets.length / columns));
  const rows = $derived(visibleRows(scrollTop, height, cell, rowCount));
  const shown = $derived(assets.slice(rows.first * columns, rows.last * columns));
</script>

<div
  class="scroller"
  bind:clientWidth={width}
  bind:clientHeight={height}
  onscroll={(event) => (scrollTop = event.currentTarget.scrollTop)}
>
  <div class="content" style:height="{rowCount * cell}px">
    {#each shown as asset, i (asset.path)}
      {@const index = rows.first * columns + i}
      <button
        class="cell"
        class:selected={selectedPath === asset.path}
        style:left="{(index % columns) * cell}px"
        style:top="{Math.floor(index / columns) * cell}px"
        title={asset.name}
        onclick={() => onselect(asset)}
      >
        <img src={thumbnailUrl(asset.path)} alt={asset.name} draggable="false" />
      </button>
    {/each}
  </div>
</div>

<style>
  .scroller {
    flex: 1;
    overflow-y: auto;
  }

  .content {
    position: relative;
  }

  .cell {
    position: absolute;
    width: 80px;
    height: 80px;
    padding: 6px;
    background: #2b2e36;
    border: 2px solid transparent;
    border-radius: 6px;
  }

  .cell:hover {
    border-color: #4a4e58;
  }

  .cell.selected {
    border-color: #d9a441;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
</style>
