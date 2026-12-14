<script lang="ts">
  import NumberField from "$lib/ui/NumberField.svelte";
  import type { ScatterSettings } from "./scatter";

  let { settings = $bindable() }: { settings: ScatterSettings } = $props();

  let open = $state(false);
  let root: HTMLElement;

  const percent = (fraction: number) => Math.round(fraction * 100);

  function onWindowPointerDown(event: PointerEvent) {
    if (open && !root.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} onkeydown={(e) => e.key === "Escape" && (open = false)} />

<div class="scatter-bar" bind:this={root}>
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

  <div class="variation">
    <button class="pill" class:open onclick={() => (open = !open)} aria-expanded={open}>
      Variation <span class="caret">▾</span>
    </button>
    {#if open}
      <div class="popup" role="dialog" aria-label="Scatter variation">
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
      </div>
    {/if}
  </div>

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
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 5px;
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

  .pill.open {
    border-color: #d9a441;
  }

  .pill.on {
    background: #d9a441;
    border-color: #d9a441;
    color: #1b1d22;
  }

  .caret {
    opacity: 0.6;
  }

  .variation {
    position: relative;
  }

  .popup {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 210px;
    padding: 10px;
    background: #24272e;
    border: 1px solid #3a3e47;
    border-radius: 6px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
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
</style>
