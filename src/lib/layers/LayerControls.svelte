<script lang="ts">
  import { setGmOnly } from "$lib/labels/commands";
  import { setAmbient, updateLayer, type LayerProps } from "$lib/map/commands";
  import type { BlendMode, Layer } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import NumberField from "$lib/ui/NumberField.svelte";

  interface Props {
    editor: Editor;
    // The active layer, or undefined when the map has none to act on.
    active: Layer | undefined;
  }

  let { editor, active }: Props = $props();

  const blendModes: BlendMode[] = ["normal", "multiply", "screen", "overlay", "add", "darken", "lighten"];

  function update(changes: Partial<LayerProps>) {
    if (active) editor.run(updateLayer(active.id, changes));
  }

  function previewAmbient(color: string) {
    if (active) editor.preview(setAmbient(active.id, color));
  }

  function previewOpacity(value: number) {
    if (active) editor.preview(updateLayer(active.id, { opacity: value / 100 }));
  }

  function commitOpacity(value: number) {
    previewOpacity(value);
    editor.commitPreview();
  }
</script>

<div class="controls">
  <select
    value={active?.blendMode ?? "normal"}
    disabled={!active}
    onchange={(e) => update({ blendMode: e.currentTarget.value as BlendMode })}
  >
    {#each blendModes as mode (mode)}
      <option value={mode}>{mode[0].toUpperCase() + mode.slice(1)}</option>
    {/each}
  </select>
  <span class="label">Opacity:</span>
  <NumberField value={Math.round((active?.opacity ?? 1) * 100)} min={0} max={100} oninput={previewOpacity} onchange={commitOpacity} />
</div>

{#if active?.kind === "lighting"}
  <div class="controls">
    <span class="label" title="The light map's color where no light reaches">Ambient:</span>
    <input
      type="color"
      value={active.ambient}
      oninput={(e) => previewAmbient(e.currentTarget.value)}
      onchange={(e) => {
        previewAmbient(e.currentTarget.value);
        editor.commitPreview();
      }}
    />
  </div>
{/if}

{#if active?.kind === "labels"}
  <div class="controls">
    <label title="Left out of exported images unless the export asks for GM-only layers">
      <input type="checkbox" checked={active.gmOnly} onchange={(e) => editor.run(setGmOnly(active.id, e.currentTarget.checked))} />
      GM only
    </label>
  </div>
{/if}

<style>
  .controls {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px 0;
  }

  .controls:last-of-type {
    padding-bottom: 6px;
  }

  .label {
    opacity: 0.6;
  }

  label {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  input[type="color"] {
    width: 40px;
    height: 24px;
    padding: 0 2px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
  }

  select {
    flex: 1;
    min-width: 0;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
  }
</style>
