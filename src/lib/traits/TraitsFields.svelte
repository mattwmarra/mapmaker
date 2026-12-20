<script lang="ts">
  import { defaultLightSettings } from "$lib/lighting/light";
  import NumberField from "$lib/ui/NumberField.svelte";
  import TerrainSelect from "./TerrainSelect.svelte";
  import { coverNames, type AssetTraits, type Cover, type StampLight } from "./traits";

  interface Props {
    traits: AssetTraits;
    onchange: (change: Partial<AssetTraits>) => void;
  }

  let { traits, onchange }: Props = $props();

  // Enough to light a small room around a torch.
  const TORCH_REACH = 4;

  function changeLight(change: Partial<StampLight>) {
    if (traits.light) onchange({ light: { ...traits.light, ...change } });
  }
</script>

<div class="row">
  <span>Terrain</span>
  <TerrainSelect terrain={traits.terrain} onchange={(terrain) => onchange({ terrain })} />
</div>
<div class="row">
  <span>Cover</span>
  <select
    value={traits.cover ?? ""}
    title="How much a creature behind it is covered"
    onchange={(e) => onchange({ cover: (e.currentTarget.value || null) as Cover | null })}
  >
    <option value="">No cover</option>
    {#each Object.entries(coverNames) as [value, name] (value)}
      <option {value}>{name}</option>
    {/each}
  </select>
</div>
<label class="row" title="Stands against a wall, like a sconce or a bookcase">
  <input type="checkbox" checked={traits.wallMounted} onchange={(e) => onchange({ wallMounted: e.currentTarget.checked })} />
  <span>Wall-mounted</span>
</label>
<label class="row" title="Every stamp of it carries a light from its center, which follows it around">
  <input
    type="checkbox"
    checked={traits.light !== null}
    onchange={(e) => onchange({ light: e.currentTarget.checked ? { ...defaultLightSettings(), reach: TORCH_REACH } : null })}
  />
  <span>Emits light</span>
</label>
{#if traits.light}
  <div class="row light">
    <input
      type="color"
      value={traits.light.color}
      title="The light's color"
      onchange={(e) => changeLight({ color: e.currentTarget.value })}
    />
    <span class="unit" title="How far the light reaches">Reach</span>
    <NumberField value={traits.light.reach} min={0.5} max={60} step={0.5} logarithmic onchange={(reach) => changeLight({ reach })} />
    <span class="unit">sq</span>
  </div>
  <div class="row light">
    <span class="unit" title="How strong the light is at its source">Intensity %</span>
    <NumberField
      value={Math.round(traits.light.intensity * 100)}
      min={0}
      max={100}
      onchange={(v) => changeLight({ intensity: v / 100 })}
    />
  </div>
  <div class="row light">
    <span class="unit" title="How much of its reach the light spends fading out">Softness %</span>
    <NumberField
      value={Math.round(traits.light.softness * 100)}
      min={0}
      max={100}
      onchange={(v) => changeLight({ softness: v / 100 })}
    />
  </div>
  <div class="row light">
    <span class="unit" title="From steady to a torch's quick flicker">Flicker %</span>
    <NumberField
      value={Math.round(traits.light.flicker * 100)}
      min={0}
      max={100}
      onchange={(v) => changeLight({ flicker: v / 100 })}
    />
  </div>
{/if}

<style>
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .row > span:first-child {
    flex: 1;
  }

  .light {
    padding-left: 20px;
  }

  .unit {
    opacity: 0.6;
  }

  select {
    height: 28px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 0 6px;
  }

  input[type="color"] {
    width: 40px;
    height: 26px;
    padding: 0 2px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }
</style>
