<script lang="ts">
  import ArtButton from "$lib/assets/ArtButton.svelte";
  import type { ArtPick } from "$lib/assets/artPick.svelte";
  import type { AssetTab } from "$lib/assets/tabs";
  import { floorDrawings } from "$lib/floors/floorTool";
  import TerrainSelect from "$lib/traits/TerrainSelect.svelte";
  import ChoiceMenu from "$lib/ui/ChoiceMenu.svelte";
  import Dropdown from "$lib/ui/Dropdown.svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import { waterPresets, type WaterSettings } from "./waterTool";

  interface Props {
    settings: WaterSettings;
    tab: AssetTab;
    // Paint mode's texture, which textured water shares so it matches the ground painted around it.
    pattern: ArtPick;
  }

  let { settings = $bindable(), tab, pattern }: Props = $props();

  const setShore = (shore: number) => (settings.shore = shore);
</script>

<div class="water-bar">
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
    <div class="group">
      <button
        class:on={!settings.textured}
        aria-pressed={!settings.textured}
        title="Shade the water from its shore color to its deep color"
        onclick={() => (settings.textured = false)}
      >
        Colors
      </button>
      <button
        class:on={settings.textured}
        aria-pressed={settings.textured}
        title="Tile a texture over the water, so it matches the map's art"
        onclick={() => (settings.textured = true)}
      >
        Texture
      </button>
    </div>
    {#if settings.textured}
      <ArtButton
        art={pattern}
        {tab}
        placeholder="Pick a texture"
        message={pattern.asset ? "Pick a texture for the water." : "No texture selected. Pick one for the water."}
      />
    {:else}
      <div class="field">
        <input type="color" bind:value={settings.shallow} title="Shallow: the color at the shore" />
        <input type="color" bind:value={settings.deep} title="Deep: the color in the middle" />
      </div>
    {/if}
    <Dropdown label="Style" title="Presets, the shore, foam, ripples and terrain for new water">
      <div class="choices" title="Start from a preset">
        {#each waterPresets as preset (preset.name)}
          <button onclick={() => Object.assign(settings, preset.style)}>{preset.name}</button>
        {/each}
      </div>
      <div class="row" title="How far from the shore the water reaches its deep color, and how far its foam reaches">
        <span>Shore</span>
        <NumberField value={settings.shore} min={0.25} max={16} step={0.25} logarithmic oninput={setShore} onchange={setShore} />
        <span class="unit">sq</span>
      </div>
      <label class="row" title="A soft light line of foam along the shore">
        <input type="checkbox" bind:checked={settings.foam} />
        Foam
      </label>
      <label class="row" title="Light rippling over the bed, brightest in the shallows">
        <input type="checkbox" bind:checked={settings.ripples} />
        Ripples
      </label>
      <div class="row">
        <span>Terrain</span>
        <TerrainSelect
          terrain={settings.terrain}
          onchange={(terrain) => (settings.terrain = terrain)}
          title="What new water means in a fight"
        />
      </div>
    </Dropdown>
  {/if}
</div>

<style>
  .water-bar {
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

  .field {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 8px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    box-sizing: border-box;
  }

  .field :global(input:not([type="color"])) {
    width: 44px;
    padding: 2px 4px;
  }

  input[type="color"] {
    width: 34px;
    height: 20px;
    padding: 0;
    background: none;
    border: none;
  }

  .unit {
    opacity: 0.6;
  }
</style>
