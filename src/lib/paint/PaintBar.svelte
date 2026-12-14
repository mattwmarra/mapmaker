<script lang="ts">
  import { texturesTab } from "$lib/assets/tabs";
  import type { Brush } from "$lib/brush/brush";
  import BrushBar from "$lib/brush/BrushBar.svelte";
  import FloorBar from "$lib/floors/FloorBar.svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import type { PaintMode } from "./paintMode.svelte";

  interface Props {
    paint: PaintMode;
    brush: Brush;
    // Softness and opacity only mean something on a paint layer; floor layers fill crisply.
    soft: boolean;
  }

  let { paint, brush, soft }: Props = $props();

  const setOpacity = (percent: number) => (paint.settings.opacity = percent / 100);
</script>

<div class="paint-bar">
  <FloorBar bind:settings={paint.settings} tab={texturesTab} patternName={paint.pattern.name} onpattern={(asset) => paint.pattern.pick(asset)} />
  {#if paint.settings.drawing === "brush"}
    <BrushBar {brush} />
  {/if}
  {#if soft}
    <div class="field" title="How far edges fade out">
      <span>Softness</span>
      <NumberField
        value={paint.settings.softness}
        min={0}
        max={8}
        step={0.25}
        oninput={(v) => (paint.settings.softness = v)}
        onchange={(v) => (paint.settings.softness = v)}
      />
      <span class="unit">sq</span>
    </div>
    <div class="field" title="How much of what is under it the paint covers">
      <span>Opacity</span>
      <NumberField value={Math.round(paint.settings.opacity * 100)} min={1} max={100} oninput={setOpacity} onchange={setOpacity} />
      <span class="unit">%</span>
    </div>
  {/if}
</div>

<style>
  .paint-bar {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 8px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 5px;
    box-sizing: border-box;
  }

  .field :global(input) {
    width: 44px;
    padding: 2px 4px;
  }

  .unit {
    opacity: 0.6;
  }
</style>
