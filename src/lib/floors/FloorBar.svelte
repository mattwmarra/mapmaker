<script lang="ts">
  import ArtButton from "$lib/assets/ArtButton.svelte";
  import type { ArtPick } from "$lib/assets/artPick.svelte";
  import type { AssetTab } from "$lib/assets/tabs";
  import ChoiceMenu from "$lib/ui/ChoiceMenu.svelte";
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
  <ChoiceMenu
    choices={floorDrawings}
    chosen={settings.drawing}
    onchoose={(drawing) => (settings.drawing = drawing)}
    title="How to draw: freehand, a shape, or a fill"
  />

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
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    box-sizing: border-box;
  }

  .group button {
    height: 100%;
    padding: 0 8px;
    background: none;
    border: none;
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  .group button.on {
    background: var(--bg-active);
    color: var(--text-strong);
  }
</style>
