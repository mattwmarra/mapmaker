<script lang="ts">
  import Dropdown from "$lib/ui/Dropdown.svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import type { ScatterSettings } from "./scatter";

  let { settings = $bindable() }: { settings: ScatterSettings } = $props();

  const percent = (fraction: number) => Math.round(fraction * 100);
</script>

<div class="scatter-bar">
  <div class="field" title="Stamps per map square the brush passes over">
    <span>Density</span>
    <NumberField
      value={settings.density}
      min={0.01}
      max={10}
      step={0.01}
      logarithmic
      onchange={(v) => (settings.density = v)}
    />
  </div>
  <div class="field" title="Smallest distance between stamps, in squares. 0 lets them overlap.">
    <span>Spacing</span>
    <NumberField value={settings.spacing} min={0} max={20} step={0.25} onchange={(v) => (settings.spacing = v)} />
  </div>

  <Dropdown label="Variation" title="How much each scattered stamp varies at random">
    <div class="row" title="Largest random turn either way">
      <span>Rotation ±</span>
      <NumberField value={settings.rotation} min={0} max={180} onchange={(v) => (settings.rotation = v)} />
      <span class="unit">°</span>
    </div>
    <div class="row" title="Largest random change in size either way">
      <span>Scale ±</span>
      <NumberField
        value={percent(settings.scale)}
        min={0}
        max={90}
        onchange={(v) => (settings.scale = v / 100)}
      />
      <span class="unit">%</span>
    </div>
    <div class="row" title="Largest random darkening">
      <span>Shade</span>
      <NumberField
        value={percent(settings.shade)}
        min={0}
        max={100}
        onchange={(v) => (settings.shade = v / 100)}
      />
      <span class="unit">%</span>
    </div>
    <div class="row" title="Largest random loss of opacity">
      <span>Fade</span>
      <NumberField value={percent(settings.fade)} min={0} max={100} onchange={(v) => (settings.fade = v / 100)} />
      <span class="unit">%</span>
    </div>
    <label class="row">
      <input type="checkbox" bind:checked={settings.flip} />
      Flip at random
    </label>
  </Dropdown>

  <button
    class="pill"
    class:on={settings.erase}
    onclick={() => (settings.erase = !settings.erase)}
    aria-pressed={settings.erase}
    title="Erase instead of scatter. With assets picked, only those are erased."
  >
    Erase
  </button>
  <button
    class="pill"
    class:on={settings.blocksLight}
    onclick={() => (settings.blocksLight = !settings.blocksLight)}
    aria-pressed={settings.blocksLight}
    title="Stamps scattered cast shadows from local lights, from the outline of their image"
  >
    Blocks light
  </button>
</div>

<style>
  .scatter-bar {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .field,
  .pill {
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

  .field :global(input) {
    width: 48px;
    padding: 2px 4px;
  }

  .pill {
    color: inherit;
    font: inherit;
  }

  .pill.on {
    background: var(--bg-active);
    border-color: var(--border-active);
    color: var(--text-strong);
  }
</style>
