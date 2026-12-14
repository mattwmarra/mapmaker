<script lang="ts">
  import type { ArtPick } from "$lib/assets/artPick.svelte";
  import { thumbnailUrl } from "$lib/assets/library";
  import PickerWindow from "$lib/assets/PickerWindow.svelte";
  import type { AssetTab } from "$lib/assets/tabs";
  import { floorDrawings, type FloorSettings } from "./floorTool";

  interface Props {
    settings: FloorSettings;
    // Painting also offers terrain; floors in a structure take patterns only.
    tab: AssetTab;
    pattern: ArtPick;
  }

  let { settings = $bindable(), tab, pattern }: Props = $props();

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
    <button class="pattern" class:missing={!pattern.asset} title={pattern.name ?? "Pick a pattern"} onclick={openPicker}>
      {#if pattern.asset}
        <img src={thumbnailUrl(pattern.asset.path)} alt="" draggable="false" />
        <span>{pattern.name}</span>
      {:else}
        <span>Pick a pattern</span>
      {/if}
    </button>
  {/if}
</div>

{#if picker}
  <PickerWindow
    {...picker}
    {tab}
    message={pattern.asset ? "Pick a texture to paint with." : "No texture selected. Pick one to paint with."}
    onchoose={(asset) => pattern.pick(asset)}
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
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 220px;
    height: 28px;
    padding: 0 8px 0 3px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 5px;
    color: inherit;
    font: inherit;
  }

  .pattern.missing {
    padding-left: 8px;
  }

  /* The swatch leads, since the builder picks a texture by how it looks; the name is there to tell look-alikes apart. */
  .pattern img {
    flex: none;
    width: 44px;
    height: 22px;
    border-radius: 3px;
    object-fit: cover;
  }

  .pattern span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pattern:hover {
    border-color: #4a4e58;
  }

  .pattern.missing span {
    opacity: 0.6;
  }
</style>
