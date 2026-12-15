<script lang="ts">
  import { visibleRows } from "./grid";
  import { thumbnailUrl, type GroupMarks, type LibraryAsset } from "./library";

  interface Props {
    assets: LibraryAsset[];
    selectedPaths: Set<string>;
    onselect: (asset: LibraryAsset, event: MouseEvent) => void;
    group: GroupMarks | null;
    ontogglemember: (asset: LibraryAsset) => void;
    onmenu?: (asset: LibraryAsset, event: MouseEvent) => void;
  }

  let { assets, selectedPaths, onselect, group, ontogglemember, onmenu }: Props = $props();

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
      {@const member = group?.paths.has(asset.path) ?? false}
      <div class="cell" style:left="{(index % columns) * cell}px" style:top="{Math.floor(index / columns) * cell}px">
        <button
          class="thumb"
          class:selected={selectedPaths.has(asset.path)}
          title={asset.name}
          onclick={(event) => onselect(asset, event)}
          oncontextmenu={(event) => onmenu?.(asset, event)}
        >
          <img src={thumbnailUrl(asset.path)} alt={asset.name} draggable="false" />
        </button>
        {#if group}
          <button
            class="star"
            class:member
            title={member ? `Remove from ${group.name}` : `Add to ${group.name}`}
            onclick={() => ontogglemember(asset)}
          >
            <svg viewBox="0 0 16 16">
              <path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
            </svg>
          </button>
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  /* Shift+click selects a run of assets, so it must not also select the page's text and images. */
  .scroller {
    flex: 1;
    overflow-y: auto;
    user-select: none;
  }

  .content {
    position: relative;
  }

  .cell {
    position: absolute;
    width: 80px;
    height: 80px;
  }

  .thumb {
    width: 100%;
    height: 100%;
    padding: 6px;
    background: #2b2e36;
    border: 2px solid transparent;
    border-radius: 6px;
    box-sizing: border-box;
  }

  .thumb:hover {
    border-color: #4a4e58;
  }

  .thumb.selected {
    border-color: #d9a441;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .star {
    position: absolute;
    top: 3px;
    right: 3px;
    display: none;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    background: rgb(27 29 34 / 0.85);
    border: none;
    border-radius: 4px;
    color: #d6d8dc;
  }

  .cell:hover .star,
  .star.member {
    display: grid;
  }

  .star.member {
    color: #d9a441;
  }

  .star svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.3;
    stroke-linejoin: round;
  }

  .star.member svg {
    fill: currentColor;
  }
</style>
