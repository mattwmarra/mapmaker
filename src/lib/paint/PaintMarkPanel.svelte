<script lang="ts">
  import type { Selection } from "$lib/edit/selection";
  import { setPaintMarks } from "$lib/map/commands";
  import { paintLayer, type PaintMark } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import NumberField from "$lib/ui/NumberField.svelte";

  interface Props {
    editor: Editor;
    selection: Selection;
    layerId: string;
  }

  let { editor, selection, layerId }: Props = $props();

  // With several marks selected the fields show the first one; changing a field sets it on all of them.
  const marks = $derived(paintLayer($editor.map, layerId).marks.filter((m) => $selection.ids.has(m.id)));
  const first = $derived(marks[0]);
  const cellSize = $derived($editor.map.cellSize);

  function changesFor(change: Partial<PaintMark>) {
    const all = paintLayer(editor.map, layerId).marks;
    return setPaintMarks(layerId, all.map((m) => ($selection.ids.has(m.id) ? { ...m, ...change } : m)));
  }

  function preview(change: Partial<PaintMark>) {
    editor.preview(changesFor(change));
  }

  function commit(change: Partial<PaintMark>) {
    editor.preview(changesFor(change));
    editor.commitPreview();
  }
</script>

{#if first}
  <section>
    <h2>{marks.length === 1 ? (first.pattern ? "Paint stroke" : "Eraser stroke") : `${marks.length} strokes`}</h2>
    <div class="row" title="How far edges fade out">
      <span>Softness sq</span>
      <NumberField
        value={first.softness / cellSize}
        min={0}
        max={8}
        step={0.25}
        oninput={(v) => preview({ softness: v * cellSize })}
        onchange={(v) => commit({ softness: v * cellSize })}
      />
    </div>
    <div class="row" title="How much of what is under it the paint covers">
      <span>Opacity %</span>
      <NumberField
        value={Math.round(first.opacity * 100)}
        min={1}
        max={100}
        oninput={(v) => preview({ opacity: v / 100 })}
        onchange={(v) => commit({ opacity: v / 100 })}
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
</style>
