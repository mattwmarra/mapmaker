<script lang="ts">
  import AssetPreview from "./AssetPreview.svelte";
  import AssetThumb from "./AssetThumb.svelte";
  import type { AssetList, Family } from "./family";
  import { visibleRows } from "./grid";
  import type { FoundAsset, GroupMarks } from "./library";

  interface Props {
    list: AssetList;
    selectedPaths: Set<string>;
    onselect: (asset: FoundAsset, index: number, event: MouseEvent | KeyboardEvent) => void;
    group: GroupMarks | null;
    ontogglemember: (asset: FoundAsset) => void;
    onmenu?: (asset: FoundAsset, event: MouseEvent) => void;
    // Opens or closes a collapsed family's variants in place.
    family?: Family | null;
    onfamily?: (index: number) => void;
  }

  let { list, selectedPaths, onselect, group, ontogglemember, onmenu, family = null, onfamily }: Props = $props();

  const cell = 84;
  // Long enough that sweeping the pointer across the grid does not flash a preview on every cell.
  const PREVIEW_DELAY = 400;

  let scroller: HTMLDivElement;
  let width = $state(0);
  let height = $state(0);
  let scrollTop = $state(0);
  let focused = $state(-1);
  let preview = $state<{ asset: FoundAsset; box: DOMRect } | null>(null);
  let hovering: number | undefined;

  const columns = $derived(Math.max(1, Math.floor(width / cell)));
  const rowCount = $derived(Math.ceil(list.total / columns));
  const rows = $derived(visibleRows(scrollTop, height, cell, rowCount));
  const first = $derived(rows.first * columns);
  const last = $derived(Math.min(rows.last * columns, list.total) - 1);
  const shown = $derived(Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i));
  const inFamily = (index: number) =>
    family !== null && index >= family.index && index < family.index + family.variants.length;

  $effect(() => {
    if (last >= first) list.load(first, last);
  });

  // Picks up where the keys last left off, so going back from the search returns to the same cell.
  export function focus() {
    moveFocus(Math.max(0, focused));
    scroller.focus();
  }

  function moveFocus(to: number) {
    focused = Math.max(0, Math.min(list.total - 1, to));
    const top = Math.floor(focused / columns) * cell;
    if (top < scroller.scrollTop) scroller.scrollTop = top;
    else if (top + cell > scroller.scrollTop + height) scroller.scrollTop = top + cell - height;
  }

  function onkeydown(event: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
    const asset = list.at(focused);
    if (event.key in steps) moveFocus(focused + steps[event.key]);
    else if (event.key === "Enter" && asset) onselect(asset, focused, event);
    else return;
    event.preventDefault();
  }

  function hover(asset: FoundAsset, event: PointerEvent & { currentTarget: HTMLElement }) {
    const box = event.currentTarget.getBoundingClientRect();
    window.clearTimeout(hovering);
    hovering = window.setTimeout(() => (preview = { asset, box }), PREVIEW_DELAY);
  }

  function leave() {
    window.clearTimeout(hovering);
    preview = null;
  }

  function select(asset: FoundAsset, index: number, event: MouseEvent) {
    focused = index;
    leave();
    onselect(asset, index, event);
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_static_element_interactions -->
<div
  class="scroller"
  tabindex="0"
  bind:this={scroller}
  bind:clientWidth={width}
  bind:clientHeight={height}
  onscroll={(event) => {
    scrollTop = event.currentTarget.scrollTop;
    leave();
  }}
  {onkeydown}
>
  <div class="content" style:height="{rowCount * cell}px">
    {#each shown as index (index)}
      {@const asset = list.at(index)}
      <div
        class="cell"
        class:variant={inFamily(index)}
        style:left="{(index % columns) * cell}px"
        style:top="{Math.floor(index / columns) * cell}px"
      >
        {#if asset}
          {@const member = group?.paths.has(asset.path) ?? false}
          <button
            class="thumb"
            class:selected={selectedPaths.has(asset.path)}
            class:focused={index === focused}
            tabindex="-1"
            aria-label={asset.name}
            onclick={(event) => select(asset, index, event)}
            oncontextmenu={(event) => onmenu?.(asset, event)}
            onpointerenter={(event) => hover(asset, event)}
            onpointerleave={leave}
          >
            <AssetThumb path={asset.path} />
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
          {#if onfamily && family?.index === index}
            <button class="variants open" title="Fold the variants back into one" onclick={() => onfamily(index)}>
              ▾ {family.variants.length}
            </button>
          {:else if onfamily && asset.variants > 1}
            <button class="variants" title="Show every variant (Alt+click)" onclick={() => onfamily(index)}>
              ▸ {asset.variants}
            </button>
          {/if}
        {:else}
          <div class="thumb loading"></div>
        {/if}
      </div>
    {/each}
  </div>
</div>

{#if preview}
  <AssetPreview {...preview} />
{/if}

<style>
  /* Shift+click selects a run of assets, so it must not also select the page's text and images. */
  .scroller {
    flex: 1;
    overflow-y: auto;
    user-select: none;
  }

  .scroller:focus-visible {
    outline: none;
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
    background: var(--bg-raised);
    border: 2px solid transparent;
    border-radius: 4px;
    box-sizing: border-box;
  }

  .cell.variant .thumb {
    background: var(--bg-hover);
  }

  .thumb.loading {
    opacity: 0.5;
  }

  .thumb:hover {
    border-color: var(--border-strong);
  }

  .scroller:focus-within .thumb.focused {
    outline: 1px dashed var(--text);
    outline-offset: -5px;
  }

  .thumb.selected {
    border-color: var(--accent);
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
    background: var(--bg-panel);
    border: none;
    border-radius: 3px;
    color: var(--text);
  }

  .cell:hover .star,
  .star.member {
    display: grid;
  }

  .star.member {
    color: var(--accent);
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

  .variants {
    position: absolute;
    bottom: 3px;
    left: 3px;
    padding: 0 4px;
    background: var(--bg-panel);
    border: none;
    border-radius: 3px;
    color: var(--text);
    font-size: 11px;
    line-height: 16px;
  }

  .variants:hover,
  .variants.open {
    color: var(--accent);
  }
</style>
