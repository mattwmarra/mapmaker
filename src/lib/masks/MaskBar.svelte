<script lang="ts">
  import type { Brush } from "$lib/brush/brush";
  import BrushBar from "$lib/brush/BrushBar.svelte";
  import { floorDrawings } from "$lib/floors/floorTool";
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import { masking } from "./masking.svelte";

  interface Props {
    brush: Brush;
    layerName: string;
  }

  let { brush, layerName }: Props = $props();

  const setOpacity = (percent: number) => (masking.opacity = percent / 100);
</script>

<div class="mask-bar">
  <span class="target" title="Brushes and shapes paint on this layer's mask">Mask of {layerName}</span>
  <div class="group">
    {#each floorDrawings as drawing (drawing.id)}
      <button
        class:on={masking.drawing === drawing.id}
        aria-pressed={masking.drawing === drawing.id}
        title={drawing.id === "fill" ? "Click to hide or reveal the whole layer" : drawing.title}
        onclick={() => (masking.drawing = drawing.id)}
      >
        {drawing.label}
      </button>
    {/each}
  </div>
  <div class="group" title={hotkeys.title("Swap hide and reveal", "mask.swap")}>
    <button class:on={masking.hides} aria-pressed={masking.hides} onclick={() => (masking.hides = true)}>Hide</button>
    <button class:on={!masking.hides} aria-pressed={!masking.hides} onclick={() => (masking.hides = false)}>Reveal</button>
  </div>
  {#if masking.drawing === "brush"}
    <BrushBar {brush} />
  {/if}
  <div class="field" title="How far edges fade out. Alt+right-drag up and down on the map changes it.">
    <span>Softness</span>
    <NumberField
      value={masking.softness}
      min={0}
      max={8}
      step={0.25}
      oninput={(v) => (masking.softness = v)}
      onchange={(v) => (masking.softness = v)}
    />
    <span class="unit">sq</span>
  </div>
  <div class="field" title="How much each stroke hides or reveals">
    <span>Opacity</span>
    <NumberField value={Math.round(masking.opacity * 100)} min={1} max={100} oninput={setOpacity} onchange={setOpacity} />
    <span class="unit">%</span>
  </div>
  <button class="done" title="Go back to working on the layer itself" onclick={() => (masking.layerId = null)}>Done</button>
</div>

<style>
  .mask-bar {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .target {
    padding: 0 4px;
    color: var(--accent);
    white-space: nowrap;
  }

  .group,
  .field,
  .done {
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
    gap: 6px;
    padding: 0 8px;
  }

  .unit {
    opacity: 0.6;
  }

  .done {
    padding: 0 10px;
    color: inherit;
    font: inherit;
  }
</style>
