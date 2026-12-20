<script lang="ts">
  import type { ExportSettings } from "$lib/export/exportMap";
  import NumberField from "$lib/ui/NumberField.svelte";

  interface Props {
    settings: ExportSettings;
    disabled: boolean;
  }

  let { settings = $bindable(), disabled }: Props = $props();
</script>

<label class="row">
  <span>Paper</span>
  <select bind:value={settings.paper} {disabled}>
    <option value="letter">Letter</option>
    <option value="a4">A4</option>
  </select>
</label>
<label class="row">
  <span>Orientation</span>
  <select bind:value={settings.landscape} {disabled}>
    <option value={false}>Portrait</option>
    <option value={true}>Landscape</option>
  </select>
</label>
<div class="row" title="Each sheet repeats this much of its neighbor, with the seam's grid line on both">
  <span>Overlap (mm)</span>
  <NumberField value={settings.overlapMm} min={0} max={25} onchange={(v) => (settings.overlapMm = v)} />
</div>
<label class="row" title="Prints floors and paint as white paper, and leaves out lighting. Walls, stamps, water and paths stay.">
  <span>Ink saver</span>
  <input type="checkbox" bind:checked={settings.inkSaver} {disabled} />
</label>

<style>
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .row span {
    flex: 1;
  }

  select {
    width: 160px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
  }
</style>
