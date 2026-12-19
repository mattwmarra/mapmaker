<script lang="ts">
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import type { Action } from "$lib/actions/action";
  import Dropdown from "$lib/ui/Dropdown.svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import { animationPreview } from "./animationPreview.svelte";
  import { shadowChange, type LightSettings } from "./light";
  import { visionCheck } from "./vision.svelte";

  interface Props {
    light: LightSettings;
    // Whether the bar shows a selected light rather than the settings for the next one.
    editing: boolean;
    cellSize: number;
    // The shape actions, which Light mode's key also steps through.
    shapes: Action[];
    // done is false while a field is being scrubbed, so a selected light can preview the change.
    onchange: (changes: Partial<LightSettings>, done: boolean) => void;
  }

  let { light, editing, cellSize, shapes, onchange }: Props = $props();

  const percent = (fraction: number) => Math.round(fraction * 100);
</script>

<div
  class="light-bar"
  class:editing
  title={editing ? `Editing the selected light. ${hotkeys.label("selection.escape")} to deselect.` : undefined}
>
  <div class="group">
    {#each shapes as shape (shape.id)}
      <button
        class="shape"
        class:on={shape.active?.()}
        title={hotkeys.title(`${shape.label}: ${shape.description}`, shape.id)}
        aria-pressed={shape.active?.()}
        onclick={shape.run}
      >
        <svg viewBox="0 0 16 16"><path d={shape.icon} /></svg>
      </button>
    {/each}
  </div>

  <div class="group" title="A light turned off stays on the map, for a variant to turn on">
    <button class:on={light.on} aria-pressed={light.on} onclick={() => onchange({ on: !light.on }, true)}>On</button>
  </div>

  <div class="group">
    <button class:on={!light.shadow} aria-pressed={!light.shadow} onclick={() => onchange(shadowChange(light, false), true)}>
      Light
    </button>
    <button
      class:on={light.shadow}
      aria-pressed={light.shadow}
      title={hotkeys.title("Shadow", "light.shadow")}
      onclick={() => onchange(shadowChange(light, true), true)}
    >
      Shadow
    </button>
  </div>

  <div class="field">
    <input
      type="color"
      value={light.color}
      title="Color"
      oninput={(e) => onchange({ color: e.currentTarget.value }, false)}
      onchange={(e) => onchange({ color: e.currentTarget.value }, true)}
    />
  </div>

  <div class="field" title="How strong the light or shadow is at its source">
    <span>Intensity</span>
    <NumberField
      value={percent(light.intensity)}
      min={0}
      max={100}
      oninput={(v) => onchange({ intensity: v / 100 }, false)}
      onchange={(v) => onchange({ intensity: v / 100 }, true)}
    />
    <span class="unit">%</span>
  </div>

  {#if light.shape === "cone"}
    <div class="field" title="The cone's full angle">
      <span>Spread</span>
      <NumberField
        value={Math.round(light.spread)}
        min={1}
        max={359}
        oninput={(v) => onchange({ spread: v }, false)}
        onchange={(v) => onchange({ spread: v }, true)}
      />
      <span class="unit">°</span>
    </div>
  {:else if light.shape === "line"}
    <div class="field" title="How far the light reaches to either side of the line">
      <span>Width</span>
      <NumberField
        value={light.width / cellSize}
        min={0.25}
        max={32}
        step={0.25}
        logarithmic
        oninput={(v) => onchange({ width: v * cellSize }, false)}
        onchange={(v) => onchange({ width: v * cellSize }, true)}
      />
      <span class="unit">sq</span>
    </div>
  {:else if light.shape === "edge"}
    <div class="field" title="How far it casts from the edge's line">
      <span>Length</span>
      <NumberField
        value={light.width / cellSize}
        min={0.25}
        max={32}
        step={0.25}
        logarithmic
        oninput={(v) => onchange({ width: v * cellSize }, false)}
        onchange={(v) => onchange({ width: v * cellSize }, true)}
      />
      <span class="unit">sq</span>
    </div>
  {/if}

  <Dropdown label="Options" title="Whether walls stop it, and how softly it fades">
    <!-- A gradient covers the whole map like the sun, so it is always global. -->
    {#if light.shape !== "gradient"}
      <div class="choices">
        <button
          class:on={light.global}
          aria-pressed={light.global}
          title={`${hotkeys.title("Global", "light.global")}: reaches everything in range, like the sun or a magical darkness. Walls never stop it.`}
          onclick={() => onchange({ global: true }, true)}
        >
          Global
        </button>
        <button
          class:on={!light.global}
          aria-pressed={!light.global}
          title="Local: stopped by walls and closed doors that block light, like a fireplace or an acid vat."
          onclick={() => onchange({ global: false }, true)}
        >
          Local
        </button>
      </div>
    {/if}
    <div class="row" title="How much of its reach the light spends fading out">
      <span>Softness</span>
      <NumberField
        value={percent(light.softness)}
        min={0}
        max={100}
        oninput={(v) => onchange({ softness: v / 100 }, false)}
        onchange={(v) => onchange({ softness: v / 100 }, true)}
      />
      <span class="unit">%</span>
    </div>
  </Dropdown>

  <Dropdown label="Animation" title="Flicker and pulse, shown in animated exports" lit={light.flicker > 0 || light.pulse > 0}>
    <div class="row" title="How hard it flickers, like a torch. Shown in animated exports.">
      <span>Flicker</span>
      <NumberField
        value={percent(light.flicker)}
        min={0}
        max={100}
        oninput={(v) => onchange({ flicker: v / 100 }, false)}
        onchange={(v) => onchange({ flicker: v / 100 }, true)}
      />
      <span class="unit">%</span>
    </div>
    <div class="row" title="How deeply it slowly brightens and dims, like magic. Shown in animated exports.">
      <span>Pulse</span>
      <NumberField
        value={percent(light.pulse)}
        min={0}
        max={100}
        oninput={(v) => onchange({ pulse: v / 100 }, false)}
        onchange={(v) => onchange({ pulse: v / 100 }, true)}
      />
      <span class="unit">%</span>
    </div>
    <label class="row" title="Plays every light's flicker and pulse on the canvas, as an animated export will show them">
      <input type="checkbox" bind:checked={animationPreview.on} />
      Preview animation
    </label>
  </Dropdown>
</div>

<!-- Apart from the light bar, since it checks the map rather than editing a light. -->
<div
  class="group"
  title={`Shades what cannot be seen from the pointer, past walls, closed doors, structures and stamps that block light. Hold ${hotkeys.label("light.vision")} for a quick look.`}
>
  <button class:on={visionCheck.on} aria-pressed={visionCheck.on} onclick={() => (visionCheck.on = !visionCheck.on)}>
    Vision
  </button>
</div>

<style>
  .light-bar {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .group,
  .field {
    display: flex;
    align-items: center;
    height: 28px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    box-sizing: border-box;
  }

  .light-bar.editing .group,
  .light-bar.editing .field {
    border-color: var(--accent);
  }

  .field {
    gap: 6px;
    padding: 0 8px;
  }

  .field :global(input:not([type="color"])) {
    width: 44px;
    padding: 2px 4px;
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

  .shape {
    display: grid;
    place-items: center;
    width: 30px;
  }

  .shape svg {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.3;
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
