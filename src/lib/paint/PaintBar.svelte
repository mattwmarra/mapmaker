<script lang="ts">
  import { texturesTab } from "$lib/assets/tabs";
  import type { Brush } from "$lib/brush/brush";
  import BrushBar from "$lib/brush/BrushBar.svelte";
  import FloorBar from "$lib/floors/FloorBar.svelte";
  import type { Layer } from "$lib/map/document";
  import PathBar from "$lib/paths/PathBar.svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import WaterBar from "$lib/water/WaterBar.svelte";
  import type { PaintMode } from "./paintMode.svelte";

  interface Props {
    paint: PaintMode;
    brush: Brush;
    // The active layer's. Softness and opacity only mean something on a paint layer; floor layers fill crisply.
    layerKind: Layer["kind"] | null;
    // Paths and water go on layers of their own, so choosing between them and textures moves to a layer of that kind.
    onkinds: (kinds: Layer["kind"][]) => void;
  }

  let { paint, brush, layerKind, onkinds }: Props = $props();

  const drawingTextures = $derived(layerKind !== "paths" && layerKind !== "water");
  const setOpacity = (percent: number) => (paint.settings.opacity = percent / 100);
</script>

<div class="paint-bar">
  <div class="group">
    <button
      class:on={drawingTextures}
      aria-pressed={drawingTextures}
      title="Paint textures across areas of a texture or paint layer"
      onclick={() => onkinds(["floor", "paint"])}
    >
      Texture
    </button>
    <button
      class:on={layerKind === "paths"}
      aria-pressed={layerKind === "paths"}
      title="Draw roads, rivers, fences and the like along a curve on a path layer"
      onclick={() => onkinds(["paths"])}
    >
      Path
    </button>
    <button
      class:on={layerKind === "water"}
      aria-pressed={layerKind === "water"}
      title="Draw ponds, rivers, seas and flooded rooms on a water layer"
      onclick={() => onkinds(["water"])}
    >
      Water
    </button>
  </div>
  {#if layerKind === "paths"}
    <PathBar bind:settings={paint.pathSettings} art={paint.pathArt} />
  {:else if layerKind === "water"}
    <WaterBar bind:settings={paint.waterSettings} />
    {#if paint.waterSettings.drawing === "brush"}
      <BrushBar {brush} />
    {/if}
  {:else}
    <FloorBar bind:settings={paint.settings} tab={texturesTab} pattern={paint.pattern} />
    {#if paint.settings.drawing === "brush"}
      <BrushBar {brush} />
    {/if}
  {/if}
  {#if layerKind === "paint"}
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
