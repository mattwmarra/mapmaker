<script lang="ts">
  import { setGmOnly } from "$lib/labels/commands";
  import { updateGroup } from "$lib/layerGroups/groupCommands";
  import { setAmbient, updateDropShadow, updateLayer, type LayerProps } from "$lib/map/commands";
  import type { BlendMode, DropShadow, Layer, LayerGroup } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import LayerTerrain from "$lib/traits/LayerTerrain.svelte";
  import NumberField from "$lib/ui/NumberField.svelte";

  interface Props {
    editor: Editor;
    // The active layer, or undefined when the map has none to act on.
    active: Layer | undefined;
    // A group picked in the panel, which blends in place of the active layer.
    group: LayerGroup | undefined;
  }

  let { editor, active, group }: Props = $props();

  const blended = $derived(group ?? active);

  // A copy, since the layer changes in place and the same object would not redraw the fields.
  const shadow = $derived.by(() => {
    const layer = $editor.map.layers.find((l) => l.id === active?.id);
    return layer?.kind === "stamps" ? { ...layer.dropShadow } : null;
  });

  const blendModes: BlendMode[] = ["normal", "multiply", "screen", "overlay", "add", "darken", "lighten"];

  function blend(changes: Partial<Pick<LayerProps, "blendMode" | "opacity">>) {
    return group ? updateGroup(group.id, changes) : updateLayer(active!.id, changes);
  }

  function previewAmbient(color: string) {
    if (active) editor.preview(setAmbient(active.id, color));
  }

  function previewOpacity(value: number) {
    if (blended) editor.preview(blend({ opacity: value / 100 }));
  }

  function commitOpacity(value: number) {
    previewOpacity(value);
    editor.commitPreview();
  }

  function previewShadow(changes: Partial<DropShadow>) {
    if (active) editor.preview(updateDropShadow(active.id, changes));
  }

  function commitShadow(changes: Partial<DropShadow>) {
    previewShadow(changes);
    editor.commitPreview();
  }
</script>

<div class="controls">
  <select
    value={blended?.blendMode ?? "normal"}
    disabled={!blended}
    onchange={(e) => editor.run(blend({ blendMode: e.currentTarget.value as BlendMode }))}
  >
    {#each blendModes as mode (mode)}
      <option value={mode}>{mode[0].toUpperCase() + mode.slice(1)}</option>
    {/each}
  </select>
  <span class="label">Opacity:</span>
  <NumberField value={Math.round((blended?.opacity ?? 1) * 100)} min={0} max={100} oninput={previewOpacity} onchange={commitOpacity} />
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

{#if shadow}
  <div class="controls">
    <label class="label" title="A soft shadow on the ground under every stamp on the layer">
      <input type="checkbox" checked={shadow.on} onchange={(e) => commitShadow({ on: e.currentTarget.checked })} />
      Drop shadow
    </label>
  </div>
  {#if shadow.on}
    <div class="controls">
      <span class="label" title="The way the shadow falls, in degrees clockwise from the right">Angle:</span>
      <NumberField
        value={shadow.angle}
        min={0}
        max={359}
        oninput={(v) => previewShadow({ angle: v })}
        onchange={(v) => commitShadow({ angle: v })}
      />
      <span class="label" title="How far the shadow falls from each stamp, in map pixels">Distance:</span>
      <NumberField
        value={shadow.distance}
        min={0}
        oninput={(v) => previewShadow({ distance: v })}
        onchange={(v) => commitShadow({ distance: v })}
      />
    </div>
    <div class="controls">
      <span class="label" title="How far the shadow's edge fades, in map pixels">Softness:</span>
      <NumberField
        value={shadow.softness}
        min={0}
        oninput={(v) => previewShadow({ softness: v })}
        onchange={(v) => commitShadow({ softness: v })}
      />
      <span class="label">Opacity:</span>
      <NumberField
        value={Math.round(shadow.opacity * 100)}
        min={0}
        max={100}
        oninput={(v) => previewShadow({ opacity: v / 100 })}
        onchange={(v) => commitShadow({ opacity: v / 100 })}
      />
    </div>
  {/if}
{/if}

{#if active?.kind === "paint" || active?.kind === "paths" || active?.kind === "water"}
  <LayerTerrain {editor} layer={active} />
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
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  select {
    flex: 1;
    min-width: 0;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
  }
</style>
