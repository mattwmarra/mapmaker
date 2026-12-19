<script lang="ts">
  import { addLayer, moveLayer, removeLayer, updateLayer, type LayerProps } from "$lib/map/commands";
  import {
    createFloorLayer,
    createLabelLayer,
    createLightingLayer,
    createPaintLayer,
    createPathLayer,
    createStampLayer,
    createStructureLayer,
    createWaterLayer,
    type Layer,
  } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import ContextMenu from "$lib/ui/ContextMenu.svelte";
  import { maskMenu, masking } from "$lib/masks/masking.svelte";
  import MaskThumb from "$lib/masks/MaskThumb.svelte";
  import type { MenuEntry } from "$lib/ui/menu";
  import Spinner from "$lib/ui/Spinner.svelte";
  import LayerControls from "./LayerControls.svelte";
  import { kindNames } from "./kindNames";
  import LayerIcon from "./LayerIcon.svelte";
  import LockIcon from "./LockIcon.svelte";

  interface Props {
    editor: Editor;
    thumbnails: Map<string, string>;
    activeLayerId: string | null;
    onactivate: (id: string) => void;
  }

  let { editor, thumbnails, activeLayerId, onactivate }: Props = $props();

  const DRAG_THRESHOLD = 4;

  let renamingId = $state<string | null>(null);
  let menu = $state<{ x: number; y: number; entries: MenuEntry[] } | null>(null);
  let dragFrom = $state<number | null>(null);
  let dropAt = $state<number | null>(null);
  let press: { index: number; startY: number } | null = null;
  // Indexed by map index; Svelte sets an entry to null when its row goes away.
  const rowElements = $state<(HTMLLIElement | null)[]>([]);
  // A layer a mode makes lands by its kind rather than where the builder is looking, so its row lights up to show where.
  let arrivedId = $state<string | null>(null);
  let knownIds = new Set<string>();

  $effect(() => {
    const ids = $editor.map.layers.map((l) => l.id);
    const arrived = ids.filter((id) => !knownIds.has(id));
    // Opening another map replaces every layer, which is not a layer arriving.
    if (arrived.length === 1 && knownIds.size === ids.length - 1) {
      arrivedId = arrived[0];
      setTimeout(() => (arrivedId = null), 1500);
    }
    knownIds = new Set(ids);
  });

  // The map stores layers bottom to top; the panel lists them top to bottom like every layer stack.
  const rows = $derived($editor.map.layers.map((layer, index) => ({ layer, index })).reverse());
  // A copy, because edits change the layer in place and Svelte only sees a new value as a change.
  const active = $derived.by(() => {
    const layer = $editor.map.layers.find((l) => l.id === activeLayerId);
    return layer && { ...layer };
  });
  const activeIndex = $derived($editor.map.layers.findIndex((l) => l.id === activeLayerId));
  const aspect = $derived($editor.map.width / $editor.map.height);

  function update(id: string, changes: Partial<LayerProps>) {
    editor.run(updateLayer(id, changes));
  }

  function add(layer: Layer) {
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

  // Like Photoshop, right-clicking a layer makes it the active one, so the menu and the controls above act on the same layer.
  function openMenu(event: MouseEvent, layer: Layer) {
    event.preventDefault();
    onactivate(layer.id);
    const entries: MenuEntry[] = [
      { label: "Rename", action: () => (renamingId = layer.id) },
      { label: layer.visible ? "Hide Layer" : "Show Layer", action: () => update(layer.id, { visible: !layer.visible }) },
      { label: layer.locked ? "Unlock Layer" : "Lock Layer", action: () => update(layer.id, { locked: !layer.locked }) },
      "separator",
      ...maskMenu(editor, layer),
      "separator",
      { label: "Delete Layer", disabled: editor.map.layers.length <= 1, action: remove },
    ];
    menu = { x: event.clientX, y: event.clientY, entries };
  }

  // Past the ends of the list, the pointer still targets the nearest end.
  function rowIndexAt(y: number) {
    const rows = rowElements.flatMap((element, index) => (element ? [{ index, rect: element.getBoundingClientRect() }] : []));
    const hit = rows.find(({ rect }) => y >= rect.top && y < rect.bottom);
    if (hit) return hit.index;
    const top = rows.reduce((a, b) => (a.rect.top < b.rect.top ? a : b));
    return y < top.rect.top ? top.index : rows.reduce((a, b) => (a.rect.top > b.rect.top ? a : b)).index;
  }

  // Pointer events rather than HTML drag and drop, which Tauri's file-drop handling blocks on Windows.
  function onPressStart(event: PointerEvent, index: number) {
    if (event.button !== 0 || renamingId) return;
    press = { index, startY: event.clientY };
  }

  function onPressMove(event: PointerEvent & { currentTarget: HTMLElement }) {
    if (!press) return;
    if (dragFrom === null) {
      if (Math.abs(event.clientY - press.startY) < DRAG_THRESHOLD) return;
      // Capturing only once the drag is real keeps a plain press working as a click.
      event.currentTarget.setPointerCapture(event.pointerId);
      dragFrom = press.index;
      onactivate(editor.map.layers[press.index].id);
    }
    dropAt = rowIndexAt(event.clientY);
  }

  function onPressEnd() {
    if (dragFrom !== null && dropAt !== null && dragFrom !== dropAt) editor.run(moveLayer(dragFrom, dropAt));
    press = null;
    dragFrom = null;
    dropAt = null;
  }
</script>

<section>
  <header>Layers</header>

  <LayerControls {editor} {active} />

  <ul>
    {#each rows as { layer, index } (layer.id)}
      <li
        bind:this={rowElements[index]}
        class:active={layer.id === activeLayerId}
        class:arrived={layer.id === arrivedId}
        class:dragging={dragFrom === index}
        class:drop-above={dropAt === index && dragFrom !== null && dragFrom < index}
        class:drop-below={dropAt === index && dragFrom !== null && dragFrom > index}
        oncontextmenu={(e) => openMenu(e, layer)}
      >
        <button
          class="eye"
          title={layer.visible ? "Hide layer" : "Show layer"}
          onclick={() => update(layer.id, { visible: !layer.visible })}
        >
          {#if layer.visible}
            <svg viewBox="0 0 16 16"><path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z" /><circle cx="8" cy="8" r="2" /></svg>
          {/if}
        </button>
        <button
          class="body"
          onclick={() => {
            // As in Photoshop, clicking the layer rather than its mask goes back to working on the layer.
            masking.layerId = null;
            onactivate(layer.id);
          }}
          ondblclick={() => (renamingId = layer.id)}
          onpointerdown={(e) => onPressStart(e, index)}
          onpointermove={onPressMove}
          onpointerup={onPressEnd}
          onpointercancel={onPressEnd}
        >
          <span class="thumb" style:aspect-ratio={aspect}>
            {#if thumbnails.has(layer.id)}
              <img src={thumbnails.get(layer.id)} alt="" draggable="false" />
            {:else}
              <Spinner />
            {/if}
          </span>
          {#if renamingId === layer.id}
            <!-- svelte-ignore a11y_autofocus -->
            <input
              class="name"
              value={layer.name}
              autofocus
              onclick={(e) => e.stopPropagation()}
              onblur={(e) => finishRename(layer.id, e.currentTarget.value)}
              onkeydown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") renamingId = null;
              }}
            />
          {:else}
            <span class="name">{layer.name}</span>
          {/if}
          {#if layer.kind === "labels" && layer.gmOnly}
            <span class="gm" title="Left out of exported images">GM</span>
          {/if}
          <span class="kind" title={kindNames[layer.kind]}><LayerIcon kind={layer.kind} /></span>
        </button>
        {#if layer.mask}
          <MaskThumb {editor} layerId={layer.id} mask={layer.mask} {onactivate} />
        {/if}
        <button
          class="icon lock"
          class:on={layer.locked}
          title={layer.locked ? "Unlock layer" : "Lock layer"}
          onclick={() => update(layer.id, { locked: !layer.locked })}
        >
          <LockIcon />
        </button>
      </li>
    {/each}
  </ul>

  <footer>
    <button class="icon" onclick={() => add(createStampLayer(`Layer ${editor.map.layers.length + 1}`, editor.map.cellSize))} title="New layer">
      <svg viewBox="0 0 16 16"><rect x="2.5" y="2.5" width="11" height="11" rx="1" /><path d="M8 5v6M5 8h6" /></svg>
    </button>
    <button class="icon" onclick={() => add(createFloorLayer("Textures"))} title="New texture layer">
      <LayerIcon kind="floor" />
    </button>
    <button class="icon" onclick={() => add(createStructureLayer("Structures"))} title="New structure layer">
      <LayerIcon kind="structure" />
    </button>
    <button class="icon" onclick={() => add(createPaintLayer("Paint"))} title="New paint layer">
      <LayerIcon kind="paint" />
    </button>
    <button class="icon" onclick={() => add(createWaterLayer("Water"))} title="New water layer">
      <LayerIcon kind="water" />
    </button>
    <button class="icon" onclick={() => add(createPathLayer("Paths"))} title="New path layer">
      <LayerIcon kind="paths" />
    </button>
    <button class="icon" onclick={() => add(createLightingLayer("Lighting"))} title="New lighting layer">
      <LayerIcon kind="lighting" />
    </button>
    <button class="icon" onclick={() => add(createLabelLayer("Labels"))} title="New label layer">
      <LayerIcon kind="labels" />
    </button>
    <button class="icon" onclick={remove} disabled={$editor.map.layers.length <= 1 || !active} title="Delete layer">
      <svg viewBox="0 0 16 16"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9" /></svg>
    </button>
  </footer>
</section>

{#if menu}
  <ContextMenu {...menu} onclose={() => (menu = null)} />
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    background: #24272e;
    border-bottom: 1px solid #33363e;
    color: #d6d8dc;
    font-size: 13px;
  }

  header {
    padding: 7px 10px;
    font-weight: 600;
    border-bottom: 1px solid #33363e;
  }

  button {
    background: none;
    border: none;
    color: inherit;
    font: inherit;
    padding: 0;
  }

  button:disabled {
    opacity: 0.35;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 3px;
  }

  .icon:hover:not(:disabled) {
    background: #33363e;
  }

  /* Faint until hovered, so every row offers a lock without the unlocked ones looking locked. */
  .lock {
    opacity: 0.25;
  }

  li:hover .lock,
  .lock.on {
    opacity: 1;
  }

  svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linejoin: round;
  }

  ul {
    max-height: 240px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
    border-top: 1px solid #33363e;
  }

  li {
    display: flex;
    align-items: center;
    padding-right: 6px;
    border-bottom: 1px solid #2c2f36;
    box-shadow: inset 0 0 0 transparent;
  }

  li.active {
    background: #3e4149;
  }

  li.arrived {
    animation: arrive 1.5s ease-out;
  }

  @keyframes arrive {
    from {
      background: rgb(217 164 65 / 0.45);
    }
  }

  li.dragging {
    opacity: 0.6;
  }

  /* A dragged layer lands above its target when moving up the stack and below it when moving down. */
  li.drop-above {
    box-shadow: inset 0 2px 0 #d9a441;
  }

  li.drop-below {
    box-shadow: inset 0 -2px 0 #d9a441;
  }

  .eye {
    display: grid;
    place-items: center;
    align-self: stretch;
    width: 30px;
    border-right: 1px solid #2c2f36;
  }

  .eye:hover {
    background: #33363e;
  }

  .body {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 5px 8px;
    text-align: left;
  }

  .thumb {
    display: grid;
    place-items: center;
    flex: none;
    height: 30px;
    max-width: 48px;
    overflow: hidden;
    border: 1px solid #4a4e58;
    /* Checkerboard, so empty parts of a layer read as transparent. */
    background: repeating-conic-gradient(#9a9a9a 0 25%, #d0d0d0 0 50%) 0 0 / 8px 8px;
  }

  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .kind {
    display: grid;
    flex: none;
    opacity: 0.55;
  }

  .gm {
    flex: none;
    padding: 0 3px;
    border: 1px solid #d9a441;
    border-radius: 3px;
    color: #d9a441;
    font-size: 10px;
    font-weight: 600;
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  input.name {
    background: #1b1d22;
    border: 1px solid #d9a441;
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 2px 4px;
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: 2px;
    padding: 4px 6px;
    border-top: 1px solid #33363e;
  }
</style>
