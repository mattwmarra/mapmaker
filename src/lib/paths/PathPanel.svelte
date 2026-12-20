<script lang="ts">
  import type { Selection } from "$lib/edit/selection";
  import { setPaths } from "$lib/map/commands";
  import { pathLayer, type Path } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import NumberField from "$lib/ui/NumberField.svelte";

  interface Props {
    editor: Editor;
    selection: Selection;
    layerId: string;
  }

  let { editor, selection, layerId }: Props = $props();

  // With several paths selected the fields show the first one; changing a field sets it on all of them.
  const paths = $derived(pathLayer($editor.map, layerId).paths.filter((p) => $selection.ids.has(p.id)));
  const first = $derived(paths[0]);

  const changesFor = (change: Partial<Path>) =>
    setPaths(
      layerId,
      pathLayer(editor.map, layerId).paths.map((p) => ($selection.ids.has(p.id) ? { ...p, ...change } : p)),
    );

  function preview(change: Partial<Path>) {
    editor.preview(changesFor(change));
  }

  function commit(change: Partial<Path>) {
    editor.preview(changesFor(change));
    editor.commitPreview();
  }

  const squares = (pixels: number) => pixels / editor.map.cellSize;
  const pixels = (squares: number) => squares * editor.map.cellSize;
</script>

{#if first}
  <section>
    <h2>{paths.length === 1 ? "Path" : `${paths.length} paths`}</h2>
    <div class="row" title="How wide the path is">
      <span>Width sq</span>
      <NumberField
        value={squares(first.width)}
        min={0.25}
        max={16}
        step={0.25}
        logarithmic
        oninput={(v) => preview({ width: pixels(v) })}
        onchange={(v) => commit({ width: pixels(v) })}
      />
    </div>
    <label class="row" title="Casts shadows from local lights, like a wall along the path">
      <span>Blocks light</span>
      <input
        type="checkbox"
        checked={paths.every((p) => p.blocksLight)}
        onchange={(e) => commit({ blocksLight: e.currentTarget.checked })}
      />
    </label>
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
