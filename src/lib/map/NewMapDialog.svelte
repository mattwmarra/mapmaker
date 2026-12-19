<script lang="ts">
  import NumberField from "$lib/ui/NumberField.svelte";
  import { createMap, type MapDocument } from "./document";

  interface Props {
    oncreate: (map: MapDocument) => void;
    oncancel: () => void;
  }

  let { oncreate, oncancel }: Props = $props();

  // The tabletop convention: one square is five feet of the game world.
  const FEET_PER_SQUARE = 5;

  let name = $state("Untitled map");
  let width = $state(30);
  let height = $state(20);
  let cellSize = $state(256);

  function create(event: SubmitEvent) {
    event.preventDefault();
    oncreate(createMap(name.trim() || "Untitled map", width, height, cellSize));
  }
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && oncancel()} />

<div class="backdrop" role="dialog" aria-modal="true" aria-label="New map" tabindex="-1" onpointerdown={(e) => e.target === e.currentTarget && oncancel()}>
  <form class="dialog" onsubmit={create}>
    <h2>New map</h2>
    <label class="row">
      <span>Name</span>
      <!-- svelte-ignore a11y_autofocus -->
      <input type="text" bind:value={name} autofocus onfocus={(e) => e.currentTarget.select()} />
    </label>
    <div class="row">
      <span>Width (squares)</span>
      <NumberField value={width} min={1} max={500} onchange={(v) => (width = v)} />
    </div>
    <div class="row">
      <span>Height (squares)</span>
      <NumberField value={height} min={1} max={500} onchange={(v) => (height = v)} />
    </div>
    <div class="row">
      <span>Pixels per square</span>
      <NumberField value={cellSize} logarithmic min={16} max={1024} onchange={(v) => (cellSize = v)} />
    </div>
    <p class="size">{width * FEET_PER_SQUARE} × {height * FEET_PER_SQUARE} ft in game</p>
    <p class="hint">{width * cellSize} × {height * cellSize} px</p>
    <div class="actions">
      <button type="button" onclick={oncancel}>Cancel</button>
      <button type="submit" class="primary">Create</button>
    </div>
  </form>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: grid;
    place-items: center;
    background: rgb(0 0 0 / 0.5);
  }

  .dialog {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 320px;
    padding: 16px;
    background: #24272e;
    border: 1px solid #3a3e47;
    border-radius: 8px;
    box-shadow: 0 16px 48px rgb(0 0 0 / 0.5);
    color: #d6d8dc;
    font-size: 13px;
  }

  h2 {
    margin: 0 0 4px;
    font-size: 15px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .row span {
    flex: 1;
  }

  input[type="text"] {
    width: 160px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
  }

  .size {
    margin: 4px 0 0;
    text-align: right;
  }

  .hint {
    margin: 0;
    opacity: 0.6;
    text-align: right;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
    margin-top: 4px;
  }

  button {
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
    color: inherit;
    font: inherit;
    padding: 5px 14px;
  }

  .primary {
    background: #d9a441;
    border-color: #d9a441;
    color: #1b1d22;
  }
</style>
