<script lang="ts">
  import ArtButton from "$lib/assets/ArtButton.svelte";
  import type { ArtPick } from "$lib/assets/artPick.svelte";
  import type { AssetTab } from "$lib/assets/tabs";
  import { floorDrawings, type FloorSettings } from "./floorTool";

  interface Props {
    settings: FloorSettings;
    // Painting also offers terrain; floors in a structure take patterns only.
    tab: AssetTab;
    pattern: ArtPick;
  }

  let { settings = $bindable(), tab, pattern }: Props = $props();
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
    <ArtButton
      art={pattern}
      {tab}
      placeholder="Pick a texture"
      message={pattern.asset ? "Pick a texture to paint with." : "No texture selected. Pick one to paint with."}
    />
  {/if}
</div>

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
</style>
