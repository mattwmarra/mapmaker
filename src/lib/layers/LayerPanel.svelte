<script lang="ts">
  import { addLayer, moveLayer, removeLayer, updateLayer, type LayerProps } from "$lib/map/commands";
  import { createLayer, type BlendMode } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import NumberField from "$lib/ui/NumberField.svelte";

  interface Props {
    editor: Editor;
    activeLayerId: string | null;
    onactivate: (id: string) => void;
  }

  let { editor, activeLayerId, onactivate }: Props = $props();

  const blendModes: BlendMode[] = ["normal", "multiply", "screen", "overlay", "add", "darken", "lighten"];

  let renamingId = $state<string | null>(null);
  let dragFrom = $state<number | null>(null);
  let dropAt = $state<number | null>(null);

  // The map stores layers bottom to top; the panel lists them top to bottom like every layer stack.
  const rows = $derived($editor.map.layers.map((layer, index) => ({ layer, index })).reverse());
  const active = $derived($editor.map.layers.find((l) => l.id === activeLayerId));
  const activeIndex = $derived($editor.map.layers.findIndex((l) => l.id === activeLayerId));

  function update(id: string, changes: Partial<LayerProps>) {
    editor.run(updateLayer(id, changes));
  }

  function add() {
    const layer = createLayer(`Layer ${editor.map.layers.length + 1}`);
    editor.run(addLayer(layer, activeIndex + 1));
    onactivate(layer.id);
  }

  function remove() {
    const index = activeIndex;
    editor.run(removeLayer(index));
    onactivate(editor.map.layers[Math.max(0, index - 1)].id);
  }

  function finishRename(id: string, name: string) {
    renamingId = null;
    const trimmed = name.trim();
    if (trimmed && trimmed !== editor.map.layers.find((l) => l.id === id)?.name) update(id, { name: trimmed });
  }

  function drop(to: number) {
    if (dragFrom !== null && dragFrom !== to) editor.run(moveLayer(dragFrom, to));
    dragFrom = null;
    dropAt = null;
  }
</script>

<section>
  <h2>Layers</h2>
  <ul>
    {#each rows as { layer, index } (layer.id)}
      <li
        class:active={layer.id === activeLayerId}
        class:drop-above={dropAt === index && dragFrom !== null && dragFrom < index}
        class:drop-below={dropAt === index && dragFrom !== null && dragFrom > index}
        class:hidden={!layer.visible}
        draggable={renamingId !== layer.id}
        ondragstart={() => (dragFrom = index)}
        ondragover={(e) => {
          e.preventDefault();
          dropAt = index;
        }}
        ondragend={() => {
          dragFrom = null;
          dropAt = null;
        }}
        ondrop={() => drop(index)}
      >
        <button
          class="icon"
          title={layer.visible ? "Hide layer" : "Show layer"}
          onclick={() => update(layer.id, { visible: !layer.visible })}
        >
          <svg viewBox="0 0 16 16" class:off={!layer.visible}>
            <path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z" />
            <circle cx="8" cy="8" r="2" />
          </svg>
        </button>
        <button
          class="icon"
          title={layer.locked ? "Unlock layer" : "Lock layer"}
          onclick={() => update(layer.id, { locked: !layer.locked })}
        >
          <svg viewBox="0 0 16 16" class:off={!layer.locked}>
            <rect x="3" y="7" width="10" height="7" rx="1" />
            <path d="M5 7V5a3 3 0 0 1 6 0v2" />
          </svg>
        </button>
        {#if renamingId === layer.id}
          <!-- svelte-ignore a11y_autofocus -->
          <input
            class="name"
            value={layer.name}
            autofocus
            onblur={(e) => finishRename(layer.id, e.currentTarget.value)}
            onkeydown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") renamingId = null;
            }}
          />
        {:else}
          <button class="name" onclick={() => onactivate(layer.id)} ondblclick={() => (renamingId = layer.id)}>
            {layer.name}
          </button>
        {/if}
        <span class="count">{layer.stamps.length}</span>
      </li>
    {/each}
  </ul>

  {#if active}
    <div class="row">
      <select value={active.blendMode} onchange={(e) => update(active.id, { blendMode: e.currentTarget.value as BlendMode })}>
        {#each blendModes as mode (mode)}
          <option value={mode}>{mode[0].toUpperCase() + mode.slice(1)}</option>
        {/each}
      </select>
      <NumberField
        value={Math.round(active.opacity * 100)}
        min={0}
        max={100}
        oninput={(v) => editor.preview(updateLayer(active.id, { opacity: v / 100 }))}
        onchange={(v) => {
          editor.preview(updateLayer(active.id, { opacity: v / 100 }));
          editor.commitPreview();
        }}
      />
      <span class="unit">%</span>
    </div>
  {/if}

  <div class="row actions">
    <button onclick={add} title="Add a layer above the active one">+ Layer</button>
    <button onclick={remove} disabled={$editor.map.layers.length <= 1 || !active} title="Delete the active layer">
      Delete
    </button>
  </div>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    background: #24272e;
    border-bottom: 1px solid #33363e;
    color: #d6d8dc;
    font-size: 13px;
  }

  h2 {
    margin: 0 0 2px;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    opacity: 0.7;
  }

  ul {
    max-height: 180px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
    background: #1b1d22;
    border: 1px solid #33363e;
    border-radius: 4px;
  }

  li {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 2px 4px;
    border-block: 2px solid transparent;
  }

  li.active {
    background: #3a3426;
  }

  /* A dragged layer lands above its target when moving up the stack and below it when moving down. */
  li.drop-above {
    border-top-color: #d9a441;
  }

  li.drop-below {
    border-bottom-color: #d9a441;
  }

  li.hidden .name {
    opacity: 0.45;
  }

  button {
    background: none;
    border: none;
    color: inherit;
    font: inherit;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border-radius: 3px;
  }

  .icon:hover {
    background: #33363e;
  }

  svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
  }

  svg.off {
    opacity: 0.3;
  }

  .name {
    flex: 1;
    min-width: 0;
    padding: 3px 4px;
    overflow: hidden;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  input.name {
    background: #1b1d22;
    border: 1px solid #d9a441;
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  .count {
    padding: 0 4px;
    font-size: 11px;
    opacity: 0.45;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  select {
    flex: 1;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
  }

  .unit {
    opacity: 0.6;
  }

  .actions button {
    flex: 1;
    padding: 4px 8px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
  }

  .actions button:disabled {
    opacity: 0.4;
  }
</style>
