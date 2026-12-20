<script lang="ts">
  import type { MapDocument } from "$lib/map/document";
  import type { Batch } from "./batchExport";

  interface Props {
    map: MapDocument;
    batch: Batch;
    // The dialog's own size, offered alongside the usual ones.
    pixelsPerSquare: number;
    disabled: boolean;
  }

  let { map, batch = $bindable(), pixelsPerSquare, disabled }: Props = $props();

  // The sizes virtual tabletops most often want.
  const PIXELS_PER_SQUARE = [70, 100, 140, 200, 280];
  const sizes = $derived([...new Set([...PIXELS_PER_SQUARE, pixelsPerSquare])].sort((a, b) => a - b));

  function toggle<T>(list: T[], value: T) {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }
</script>

{#snippet choice<T>(label: string, list: T[], value: T, change: (list: T[]) => void)}
  <label>
    <input type="checkbox" checked={list.includes(value)} {disabled} onchange={() => change(toggle(list, value))} />
    {label}
  </label>
{/snippet}

<fieldset {disabled}>
  <span>Variants</span>
  <div class="choices">
    {#each map.variants as variant (variant.id)}
      {@render choice(variant.name, batch.variants, variant.id, (variants) => (batch.variants = variants))}
    {/each}
  </div>
  <span>For</span>
  <div class="choices">
    {@render choice("GM", batch.audiences, "gm", (audiences) => (batch.audiences = audiences))}
    {@render choice("Players", batch.audiences, "player", (audiences) => (batch.audiences = audiences))}
  </div>
  <span>Grid</span>
  <div class="choices">
    {@render choice("With grid", batch.grids, true, (grids) => (batch.grids = grids))}
    {@render choice("Gridless", batch.grids, false, (grids) => (batch.grids = grids))}
  </div>
  <span>Pixels per square</span>
  <div class="choices">
    {#each sizes as size (size)}
      {@render choice(String(size), batch.pixelsPerSquare, size, (sizes) => (batch.pixelsPerSquare = sizes))}
    {/each}
  </div>
</fieldset>

<style>
  fieldset {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 6px 10px;
    margin: 0;
    padding: 8px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
  }

  label {
    display: flex;
    align-items: center;
    gap: 4px;
  }
</style>
