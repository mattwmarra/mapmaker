<script lang="ts">
  import { setCellSize, updateGrid } from "$lib/map/commands";
  import type { Grid, GridStyle } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import NumberField from "$lib/ui/NumberField.svelte";
  import { nearestWholeSquareSize, wholeSquareSizes } from "./wholeSquares";

  let { editor }: { editor: Editor } = $props();

  const styles: GridStyle[] = ["solid", "dashed", "dotted"];
  const MIN_SQUARE = 16;
  const MAX_SQUARE = 1024;

  let open = $state(false);
  let keepWholeSquares = $state(true);
  let root: HTMLElement;

  // Copies, because the editor changes the map in place and an unchanged object would not refresh the window.
  const grid = $derived({ ...$editor.map.grid });
  const map = $derived({ ...$editor.map });
  const squares = (pixels: number) => Number((pixels / map.cellSize).toFixed(2));
  const wholeSizes = $derived(wholeSquareSizes(map.width, map.height, MIN_SQUARE, MAX_SQUARE));
  const fitSquare = $derived((size: number) => (keepWholeSquares ? nearestWholeSquareSize(size, wholeSizes) : size));

  function commitCellSize(size: number) {
    editor.preview(setCellSize(size));
    editor.commitPreview();
  }

  // Turning the toggle on fixes a size that already leaves partial squares, rather than waiting for the next edit.
  function toggleWholeSquares() {
    keepWholeSquares = !keepWholeSquares;
    const fitted = fitSquare(map.cellSize);
    if (fitted !== map.cellSize) commitCellSize(fitted);
  }

  function previewGrid(changes: Partial<Grid>) {
    editor.preview(updateGrid(changes));
  }

  function commitGrid(changes: Partial<Grid>) {
    editor.preview(updateGrid(changes));
    editor.commitPreview();
  }

  function onWindowPointerDown(event: PointerEvent) {
    if (open && !root.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} onkeydown={(e) => e.key === "Escape" && (open = false)} />

<div class="grid-menu" bind:this={root}>
  <button class="trigger" class:open onclick={() => (open = !open)} title="Grid settings" aria-expanded={open}>
    <svg viewBox="0 0 16 16">
      <rect x="2" y="2" width="12" height="12" rx="1" />
      <path d="M6 2v12M10 2v12M2 6h12M2 10h12" />
    </svg>
  </button>

  {#if open}
    <div class="popup" role="dialog" aria-label="Grid settings">
      <h2>Grid</h2>
      <label class="row">
        <input type="checkbox" checked={grid.visible} onchange={(e) => commitGrid({ visible: e.currentTarget.checked })} />
        Show grid
      </label>

      <div class="segmented">
        {#each styles as style (style)}
          <button class:active={grid.style === style} onclick={() => commitGrid({ style })}>
            {style[0].toUpperCase() + style.slice(1)}
          </button>
        {/each}
      </div>

      <div class="row">
        <span>Square size</span>
        <button
          class="lock"
          class:on={keepWholeSquares}
          onclick={toggleWholeSquares}
          aria-pressed={keepWholeSquares}
          title="Keep whole squares: square size only changes to sizes that divide the map evenly, so the map never ends in a partial square"
        >
          <svg viewBox="0 0 16 16">
            <path d="M6.5 9.5l3-3" />
            <path d="M7 4.5l1.2-1.2a2.5 2.5 0 0 1 3.5 3.5L10.5 8" />
            <path d="M9 11.5l-1.2 1.2a2.5 2.5 0 0 1-3.5-3.5L5.5 8" />
          </svg>
        </button>
        <NumberField
          value={map.cellSize}
          logarithmic
          min={MIN_SQUARE}
          max={MAX_SQUARE}
          constrain={fitSquare}
          oninput={(v) => editor.preview(setCellSize(v))}
          onchange={commitCellSize}
        />
        <span class="unit">px</span>
      </div>
      <p class="hint">{squares(map.width)} × {squares(map.height)} squares</p>

      <div class="row">
        <span>Line weight</span>
        <NumberField
          value={grid.weight}
          logarithmic
          min={0.5}
          max={64}
          step={0.5}
          oninput={(v) => previewGrid({ weight: v })}
          onchange={(v) => commitGrid({ weight: v })}
        />
        <span class="unit">px</span>
      </div>

      {#if grid.style !== "solid"}
        <div class="row">
          <span>{grid.style === "dashed" ? "Dash" : "Dot"} spacing</span>
          <NumberField
            value={grid.spacing}
            logarithmic
            min={2}
            max={1024}
            oninput={(v) => previewGrid({ spacing: v })}
            onchange={(v) => commitGrid({ spacing: v })}
          />
          <span class="unit">px</span>
        </div>
      {/if}

      <div class="row">
        <span>Color</span>
        <input
          type="color"
          value={grid.color}
          oninput={(e) => previewGrid({ color: e.currentTarget.value })}
          onchange={(e) => commitGrid({ color: e.currentTarget.value })}
        />
        <NumberField
          value={Math.round(grid.opacity * 100)}
          min={0}
          max={100}
          oninput={(v) => previewGrid({ opacity: v / 100 })}
          onchange={(v) => commitGrid({ opacity: v / 100 })}
        />
        <span class="unit">%</span>
      </div>
    </div>
  {/if}
</div>

<style>
  /* Floats over the top-right corner of the canvas. */
  .grid-menu {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 5;
    color: var(--text);
    font-size: 12px;
  }

  button {
    background: none;
    border: none;
    color: inherit;
    font: inherit;
  }

  .trigger {
    display: grid;
    place-items: center;
    width: 30px;
    height: 28px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.35);
  }

  .trigger:hover,
  .trigger.open {
    border-color: var(--accent);
  }

  svg {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.3;
  }

  h2 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    opacity: 0.7;
  }

  .popup {
    position: absolute;
    top: calc(100% + 4px);
    right: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 250px;
    padding: 10px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .row > span:first-child {
    flex: 1;
  }

  .lock {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  .lock.on {
    background: var(--bg-active);
    border-color: var(--border-active);
    color: var(--text-strong);
  }

  .unit {
    width: 14px;
    opacity: 0.6;
  }

  .hint {
    margin: -4px 0 0;
    font-size: 12px;
    opacity: 0.55;
    text-align: right;
  }

  .segmented {
    display: flex;
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  .segmented button {
    flex: 1;
    padding: 4px 0;
    border-radius: 3px;
  }

  .segmented button.active {
    background: var(--bg-active);
    color: var(--text-strong);
  }

  input[type="color"] {
    width: 34px;
    height: 26px;
    padding: 0 2px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }
</style>
