<script lang="ts">
  import type { PickedAsset } from "$lib/assets/pick";
  import PickerWindow from "$lib/assets/PickerWindow.svelte";
  import type { AssetTab } from "$lib/assets/tabs";
  import { floorDrawings, type FloorSettings } from "./floorTool";

  interface Props {
    settings: FloorSettings;
    // Painting also offers terrain; floors in a structure take patterns only.
    tab: AssetTab;
    // The picked pattern's file name, or null before one is picked.
    patternName: string | null;
    onpattern: (asset: PickedAsset) => void;
  }

  let { settings = $bindable(), tab, patternName, onpattern }: Props = $props();

  let picker = $state<{ x: number; y: number } | null>(null);

  function openPicker(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
    const box = event.currentTarget.getBoundingClientRect();
    picker = { x: box.left, y: box.bottom + 4 };
  }
</script>

<div class="floor-bar">
  <div class="group">
    {#each floorDrawings as drawing (drawing.id)}
      <button
        class:on={settings.drawing === drawing.id}
        aria-pressed={settings.drawing === drawing.id}
        title={drawing.title}
        onclick={() => (settings.drawing = drawing.id)}
      >
        {drawing.label}
      </button>
    {/each}
  </div>

  <div class="group">
    <button class:on={!settings.erase} aria-pressed={!settings.erase} onclick={() => (settings.erase = false)}>Paint</button>
    <button class:on={settings.erase} aria-pressed={settings.erase} onclick={() => (settings.erase = true)}>Erase</button>
  </div>

  {#if !settings.erase}
    <button class="pattern" class:missing={!patternName} title="Change the pattern" onclick={openPicker}>
      {patternName ?? "Pick a pattern"}
    </button>
  {/if}
</div>

{#if picker}
  <PickerWindow
    {...picker}
    {tab}
    message={patternName ? "Pick a texture to paint with." : "No texture selected. Pick one to paint with."}
    onchoose={onpattern}
    onclose={() => (picker = null)}
  />
{/if}

<style>
  .floor-bar {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .group {
    display: flex;
    align-items: center;
    height: 28px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 5px;
    box-sizing: border-box;
  }

  .group button {
    height: 100%;
    padding: 0 8px;
    background: none;
    border: none;
    border-radius: 4px;
    color: inherit;
    font: inherit;
  }

  .group button.on {
    background: #d9a441;
    color: #1b1d22;
  }

  .pattern {
    max-width: 220px;
    height: 28px;
    overflow: hidden;
    padding: 0 8px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 5px;
    color: inherit;
    font: inherit;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pattern:hover {
    border-color: #4a4e58;
  }

  .pattern.missing {
    opacity: 0.6;
  }
</style>
