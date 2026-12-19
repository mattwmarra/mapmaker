<script lang="ts">
  import { onDestroy } from "svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import type { LastStroke } from "./lastStroke.svelte";
  import type { ScatterSettings } from "./scatter";
  import { randomSeed } from "./stroke";

  let { lastStroke }: { lastStroke: LastStroke } = $props();

  const percent = (fraction: number) => Math.round(fraction * 100);

  function change(settings: Partial<ScatterSettings>) {
    const { stroke } = lastStroke;
    if (stroke) lastStroke.relay({ ...stroke.settings, ...settings }, stroke.seed);
  }

  function reseed(seed: number) {
    const { stroke } = lastStroke;
    if (stroke) lastStroke.relay(stroke.settings, seed);
  }

  // Leaving Scatter mode is a move on to something else.
  onDestroy(() => (lastStroke.stroke = null));
</script>

{#if lastStroke.stroke}
  {@const { settings, seed } = lastStroke.stroke}
  <div class="stroke-panel" role="dialog" aria-label="Last scatter stroke">
    <h2>Last stroke</h2>
    <div class="row" title="Stamps per map square the brush passed over">
      <span>Density</span>
      <NumberField
        value={settings.density}
        min={0.01}
        max={10}
        step={0.01}
        logarithmic
        oninput={(v) => change({ density: v })}
        onchange={(v) => change({ density: v })}
      />
    </div>
    <div class="row" title="Smallest distance between stamps, in squares. 0 lets them overlap.">
      <span>Spacing</span>
      <NumberField
        value={settings.spacing}
        min={0}
        max={20}
        step={0.25}
        oninput={(v) => change({ spacing: v })}
        onchange={(v) => change({ spacing: v })}
      />
    </div>
    <div class="row" title="Largest random turn either way">
      <span>Rotation ±</span>
      <NumberField
        value={settings.rotation}
        min={0}
        max={180}
        oninput={(v) => change({ rotation: v })}
        onchange={(v) => change({ rotation: v })}
      />
      <span class="unit">°</span>
    </div>
    <div class="row" title="Largest random change in size either way">
      <span>Scale ±</span>
      <NumberField
        value={percent(settings.scale)}
        min={0}
        max={90}
        oninput={(v) => change({ scale: v / 100 })}
        onchange={(v) => change({ scale: v / 100 })}
      />
      <span class="unit">%</span>
    </div>
    <div class="row" title="Largest random darkening">
      <span>Shade</span>
      <NumberField
        value={percent(settings.shade)}
        min={0}
        max={100}
        oninput={(v) => change({ shade: v / 100 })}
        onchange={(v) => change({ shade: v / 100 })}
      />
      <span class="unit">%</span>
    </div>
    <div class="row" title="Largest random loss of opacity">
      <span>Fade</span>
      <NumberField
        value={percent(settings.fade)}
        min={0}
        max={100}
        oninput={(v) => change({ fade: v / 100 })}
        onchange={(v) => change({ fade: v / 100 })}
      />
      <span class="unit">%</span>
    </div>
    <label class="row">
      <input type="checkbox" checked={settings.flip} onchange={(e) => change({ flip: e.currentTarget.checked })} />
      Flip at random
    </label>
    <div class="row" title="The same seed and settings always lay the same stamps">
      <span>Seed</span>
      <NumberField value={seed} min={0} max={99999} oninput={reseed} onchange={reseed} />
      <button onclick={() => reseed(randomSeed())} title="Lay the stroke again with a new seed">Reroll</button>
    </div>
  </div>
{/if}

<style>
  .stroke-panel {
    position: absolute;
    top: 48px;
    left: 8px;
    z-index: 5;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 210px;
    padding: 10px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
    color: var(--text);
    font-size: 12px;
  }

  h2 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    opacity: 0.7;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .row > span:first-child {
    flex: 1;
  }

  .unit {
    width: 12px;
    opacity: 0.6;
  }

  button {
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 2px 8px;
  }
</style>
