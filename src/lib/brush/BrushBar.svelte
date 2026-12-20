<script lang="ts">
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import type { Brush } from "./brush";

  let { brush }: { brush: Brush } = $props();
</script>

<div class="brush-bar" title={`Brush size. ${hotkeys.label("brush.smaller")} and ${hotkeys.label("brush.larger")} shrink and grow it, and so does Alt+right-drag across the map.`}>
  <span>Size</span>
  <NumberField
    value={$brush.squares}
    min={0.25}
    max={32}
    step={0.25}
    logarithmic
    oninput={(v) => brush.setSize(v)}
    onchange={(v) => brush.setSize(v)}
  />
  <span class="unit">sq</span>
</div>

<style>
  .brush-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 8px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  .brush-bar :global(input) {
    width: 52px;
    padding: 2px 4px;
  }

  .unit {
    opacity: 0.6;
  }
</style>
