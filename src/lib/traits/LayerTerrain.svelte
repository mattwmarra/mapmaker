<script lang="ts">
  import { setWaterBodies } from "$lib/map/commands";
  import type { PaintLayer, PathLayer, WaterLayer } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import { setLayerTerrain } from "./commands";
  import TerrainSelect from "./TerrainSelect.svelte";
  import type { Terrain } from "./traits";

  interface Props {
    editor: Editor;
    layer: PaintLayer | PathLayer | WaterLayer;
  }

  let { editor, layer }: Props = $props();

  // Each body of water keeps its own terrain, so the layer shows one only while they all agree.
  const terrain = $derived.by(() => {
    if (layer.kind !== "water") return layer.terrain;
    const first = layer.bodies[0]?.terrain ?? null;
    return layer.bodies.every((b) => b.terrain === first) ? first : null;
  });

  function change(next: Terrain | null) {
    if (layer.kind !== "water") return editor.run(setLayerTerrain(layer.id, next));
    editor.run(setWaterBodies(layer.id, layer.bodies.map((b) => ({ ...b, terrain: next }))));
  }
</script>

<div class="controls">
  <span class="label">Terrain:</span>
  <TerrainSelect
    {terrain}
    onchange={change}
    title={layer.kind === "water" ? "What every body of water on the layer means in a fight" : undefined}
  />
</div>

<style>
  .controls {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
  }

  .controls :global(select) {
    flex: 1;
  }

  .label {
    opacity: 0.6;
  }
</style>
