<script lang="ts">
  import type { Selection } from "$lib/edit/selection";
  import { labelLayer, type Label, type LabelFont } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import NumberField from "$lib/ui/NumberField.svelte";
  import { updateLabels, type LabelProps } from "./commands";
  import { labelFonts } from "./fonts";

  interface Props {
    editor: Editor;
    selection: Selection;
    layerId: string;
  }

  let { editor, selection, layerId }: Props = $props();

  const alignments: { id: Label["align"]; name: string }[] = [
    { id: "left", name: "Left" },
    { id: "center", name: "Center" },
    { id: "right", name: "Right" },
  ];

  // With several labels selected the fields show the first one; changing a field sets it on all of them.
  const labels = $derived(labelLayer($editor.map, layerId).labels.filter((l) => $selection.ids.has(l.id)));
  const first = $derived(labels[0]);

  function changesFor(change: Partial<LabelProps>) {
    return updateLabels(layerId, new Map(labels.map((l) => [l.id, change])));
  }

  function preview(change: Partial<LabelProps>) {
    editor.preview(changesFor(change));
  }

  function commit(change: Partial<LabelProps>) {
    editor.preview(changesFor(change));
    editor.commitPreview();
  }

  // A label with no text could no longer be seen or clicked, so clearing the field puts the text back instead.
  function commitText(text: string) {
    if (text.trim()) commit({ text: text.trim() });
    else editor.cancelPreview();
  }

  const degrees = (radians: number) => Math.round((radians * 180) / Math.PI);
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
</script>

{#if first}
  <section>
    <h2>{labels.length === 1 ? "Label" : `${labels.length} labels`}</h2>
    {#if labels.length === 1}
      <textarea
        rows="2"
        value={first.text}
        oninput={(e) => preview({ text: e.currentTarget.value })}
        onchange={(e) => commitText(e.currentTarget.value)}
      ></textarea>
    {/if}
    <label class="row">
      <span>Font</span>
      <select value={first.font} onchange={(e) => commit({ font: e.currentTarget.value as LabelFont })}>
        {#each Object.entries(labelFonts) as [id, font] (id)}
          <option value={id} style:font-family={font.family}>{font.name}</option>
        {/each}
      </select>
    </label>
    <label class="row">
      <span>Align</span>
      <select value={first.align} onchange={(e) => commit({ align: e.currentTarget.value as Label["align"] })}>
        {#each alignments as a (a.id)}
          <option value={a.id}>{a.name}</option>
        {/each}
      </select>
    </label>
    <div class="row" title="The font size, in map pixels">
      <span>Size px</span>
      <NumberField
        value={Math.round(first.size)}
        logarithmic
        min={4}
        max={4096}
        oninput={(v) => preview({ size: v })}
        onchange={(v) => commit({ size: v })}
      />
    </div>
    <div class="row">
      <span>Color</span>
      <input
        type="color"
        value={first.color}
        oninput={(e) => preview({ color: e.currentTarget.value })}
        onchange={(e) => commit({ color: e.currentTarget.value })}
      />
    </div>
    <div class="row" title="Traced around every letter so the text reads over any part of the map">
      <span>Outline px</span>
      <NumberField
        value={Math.round(first.outline.width)}
        min={0}
        max={256}
        oninput={(v) => preview({ outline: { ...first.outline, width: v } })}
        onchange={(v) => commit({ outline: { ...first.outline, width: v } })}
      />
      <input
        type="color"
        value={first.outline.color}
        oninput={(e) => preview({ outline: { ...first.outline, color: e.currentTarget.value } })}
        onchange={(e) => commit({ outline: { ...first.outline, color: e.currentTarget.value } })}
      />
    </div>
    <div class="row" title="Or drag the round handle above the selection: Shift snaps to 15° steps, Alt to 90°">
      <span>Rotation °</span>
      <NumberField
        value={degrees(first.rotation)}
        oninput={(v) => preview({ rotation: radians(v) })}
        onchange={(v) => commit({ rotation: radians(v) })}
      />
    </div>
  </section>
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    background: var(--bg-panel);
    border-bottom: 1px solid var(--divider);
    color: var(--text);
    font-size: 12px;
  }

  h2 {
    margin: 0 0 2px;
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

  .row span {
    flex: 1;
  }

  textarea,
  select {
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
  }

  textarea {
    resize: vertical;
  }

  select {
    width: 120px;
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
