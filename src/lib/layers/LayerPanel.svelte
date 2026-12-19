<script lang="ts">
  import { SvelteSet } from "svelte/reactivity";
  import { groupLayer, placeLayer, removeGroup, ungroup, updateGroup } from "$lib/layerGroups/groupCommands";
  import GroupRow from "$lib/layerGroups/GroupRow.svelte";
  import { dropOnRow, rowId, stackRows, type StackRow } from "$lib/layerGroups/stackRows";
  import { addLayer, removeLayer, updateLayer, type LayerProps } from "$lib/map/commands";
  import {
    createFloorLayer,
    createLabelLayer,
    createLayerGroup,
    createLightingLayer,
    createPaintLayer,
    createPathLayer,
    createStampLayer,
    createStructureLayer,
    createWaterLayer,
    layerShown,
    type Layer,
    type LayerGroup,
  } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import ContextMenu from "$lib/ui/ContextMenu.svelte";
  import { maskMenu } from "$lib/masks/masking.svelte";
  import type { MenuEntry } from "$lib/ui/menu";
  import VariantMenu from "$lib/variants/VariantMenu.svelte";
  import LayerControls from "./LayerControls.svelte";
  import LayerIcon from "./LayerIcon.svelte";
  import LayerRow from "./LayerRow.svelte";

  interface Props {
    editor: Editor;
    thumbnails: Map<string, string>;
    activeLayerId: string | null;
    // A group picked in place of a layer, which blends, hides, locks and moves as one.
    activeGroupId: string | null;
    onactivate: (id: string) => void;
    onactivategroup: (id: string) => void;
  }

  let { editor, thumbnails, activeLayerId, activeGroupId, onactivate, onactivategroup }: Props = $props();

  const DRAG_THRESHOLD = 4;

  let renamingId = $state<string | null>(null);
  let menu = $state<{ x: number; y: number; entries: MenuEntry[] } | null>(null);
  let dragFrom = $state<string | null>(null);
  let dropAt = $state<string | null>(null);
  let press: { id: string; startY: number } | null = null;
  // By row id; Svelte sets an entry to null when its row goes away.
  const rowElements = $state<Record<string, HTMLLIElement | null>>({});
  // Closed groups show only their own row.
  const closed = new SvelteSet<string>();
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

  const rows = $derived(stackRows($editor.map, closed));
  const position = (id: string) => rows.findIndex((r) => rowId(r) === id);
  // Copies, because edits change the layer or group in place and Svelte only sees a new value as a change.
  const group = $derived.by(() => {
    const picked = $editor.map.groups.find((g) => g.id === activeGroupId);
    return picked && { ...picked };
  });
  const active = $derived.by(() => {
    const layer = $editor.map.layers.find((l) => l.id === activeLayerId);
    return layer && !group ? { ...layer } : undefined;
  });
  const activeIndex = $derived($editor.map.layers.findIndex((l) => l.id === activeLayerId));
  const aspect = $derived($editor.map.width / $editor.map.height);

  const membersOf = (groupId: string) => editor.map.layers.filter((l) => l.group === groupId);

  function update(id: string, changes: Partial<LayerProps>) {
    editor.run(updateLayer(id, changes));
  }

  // A new layer goes in the picked group, or the active layer's, on top, opening the group and ready to name.
  function add(layer: Layer) {
    if (group) {
      layer.group = group.id;
      editor.run(addLayer(layer, editor.map.layers.indexOf(membersOf(group.id).at(-1)!) + 1));
    } else {
      layer.group = active?.group ?? null;
      editor.run(addLayer(layer, activeIndex + 1));
    }
    if (layer.group) closed.delete(layer.group);
    onactivate(layer.id);
    renamingId = layer.id;
  }

  // The last layer of a group takes the group with it.
  function remove() {
    if (group) {
      removeGroupRow(group);
      return;
    }
    const index = activeIndex;
    const layer = editor.map.layers[index];
    editor.run(layer.group && membersOf(layer.group).length === 1 ? removeGroup(layer.group) : removeLayer(index));
    onactivate(editor.map.layers[Math.max(0, index - 1)].id);
  }

  function removeGroupRow(picked: LayerGroup) {
    const below = editor.map.layers.indexOf(membersOf(picked.id)[0]) - 1;
    editor.run(removeGroup(picked.id));
    onactivate(editor.map.layers[Math.max(0, below)].id);
  }

  function makeGroup(layer: Layer) {
    const made = createLayerGroup(`Group ${editor.map.groups.length + 1}`);
    editor.run(groupLayer(layer.id, made));
    onactivategroup(made.id);
    renamingId = made.id;
  }

  // Out just above the group, as near as it can be to where it was.
  function leaveGroup(layer: Layer) {
    editor.run(placeLayer(layer.id, membersOf(layer.group!).at(-1)!.id, true, null));
  }

  function rename(row: StackRow, name: string | null) {
    renamingId = null;
    if (!name) return;
    editor.run(row.kind === "layer" ? updateLayer(row.layer.id, { name }) : updateGroup(row.group.id, { name }));
  }

  // Like Photoshop, right-clicking a row makes it the active one, so the menu and the controls above act on the same thing.
  function openMenu(event: MouseEvent, row: StackRow) {
    event.preventDefault();
    menu = { x: event.clientX, y: event.clientY, entries: row.kind === "layer" ? layerMenu(row.layer) : groupMenu(row.group) };
  }

  function layerMenu(layer: Layer): MenuEntry[] {
    onactivate(layer.id);
    return [
      { label: "Rename", action: () => (renamingId = layer.id) },
      { label: layer.visible ? "Hide Layer" : "Show Layer", action: () => update(layer.id, { visible: !layer.visible }) },
      { label: layer.locked ? "Unlock Layer" : "Lock Layer", action: () => update(layer.id, { locked: !layer.locked }) },
      "separator",
      layer.group
        ? { label: "Remove from Group", action: () => leaveGroup(layer) }
        : { label: "Group Layer", action: () => makeGroup(layer) },
      "separator",
      ...maskMenu(editor, layer),
      "separator",
      { label: "Delete Layer", disabled: editor.map.layers.length <= 1, action: remove },
    ];
  }

  function groupMenu(picked: LayerGroup): MenuEntry[] {
    onactivategroup(picked.id);
    const change = (changes: Partial<LayerGroup>) => () => editor.run(updateGroup(picked.id, changes));
    return [
      { label: "Rename", action: () => (renamingId = picked.id) },
      { label: picked.visible ? "Hide Group" : "Show Group", action: change({ visible: !picked.visible }) },
      { label: picked.locked ? "Unlock Group" : "Lock Group", action: change({ locked: !picked.locked }) },
      "separator",
      {
        label: "Ungroup",
        action: () => {
          const top = membersOf(picked.id).at(-1)!;
          editor.run(ungroup(picked.id));
          onactivate(top.id);
        },
      },
      {
        label: "Delete Group",
        disabled: membersOf(picked.id).length === editor.map.layers.length,
        action: () => removeGroupRow(picked),
      },
    ];
  }

  function activateRow(row: StackRow) {
    if (row.kind === "layer") onactivate(row.layer.id);
    else onactivategroup(row.group.id);
  }

  // Past the ends of the list, the pointer still targets the nearest end.
  function rowAt(y: number) {
    const placed = rows.flatMap((row) => {
      const element = rowElements[rowId(row)];
      return element ? [{ id: rowId(row), rect: element.getBoundingClientRect() }] : [];
    });
    const hit = placed.find(({ rect }) => y >= rect.top && y < rect.bottom);
    if (hit) return hit.id;
    return y < placed[0].rect.top ? placed[0].id : placed.at(-1)!.id;
  }

  // Pointer events rather than HTML drag and drop, which Tauri's file-drop handling blocks on Windows.
  function dragHandlers(row: StackRow) {
    return {
      onpointerdown: (event: PointerEvent) => {
        if (event.button !== 0 || renamingId) return;
        press = { id: rowId(row), startY: event.clientY };
      },
      onpointermove: (event: PointerEvent & { currentTarget: HTMLElement }) => {
        if (!press) return;
        if (dragFrom === null) {
          if (Math.abs(event.clientY - press.startY) < DRAG_THRESHOLD) return;
          // Capturing only once the drag is real keeps a plain press working as a click.
          event.currentTarget.setPointerCapture(event.pointerId);
          dragFrom = press.id;
          activateRow(row);
        }
        dropAt = rowAt(event.clientY);
      },
      onpointerup: endDrag,
      onpointercancel: endDrag,
    };
  }

  function endDrag() {
    const from = rows.find((r) => rowId(r) === dragFrom);
    const to = rows.find((r) => rowId(r) === dropAt);
    const command = from && to ? dropOnRow(rows, from, to) : null;
    if (command) editor.run(command);
    press = null;
    dragFrom = null;
    dropAt = null;
  }
</script>

<section>
  <header>
    Layers
    <VariantMenu {editor} />
  </header>

  <LayerControls {editor} {active} {group} />

  <ul>
    {#each rows as row (rowId(row))}
      {@const id = rowId(row)}
      <li
        bind:this={rowElements[id]}
        class:active={row.kind === "layer" ? !group && id === activeLayerId : id === activeGroupId}
        class:grouped={row.kind === "layer" && row.grouped}
        class:hidden-by-group={row.kind === "layer" && row.layer.visible && !layerShown($editor.map, row.layer)}
        class:arrived={id === arrivedId}
        class:dragging={dragFrom === id}
        class:drop-above={dropAt === id && dragFrom !== null && position(dragFrom) > position(id)}
        class:drop-below={dropAt === id && dragFrom !== null && position(dragFrom) < position(id)}
        oncontextmenu={(e) => openMenu(e, row)}
      >
        {#if row.kind === "layer"}
          <LayerRow
            {editor}
            layer={row.layer}
            thumbnail={thumbnails.get(id)}
            {aspect}
            renaming={renamingId === id}
            onrename={(name) => rename(row, name)}
            onstartrename={() => (renamingId = id)}
            {onactivate}
            drag={dragHandlers(row)}
          />
        {:else}
          <GroupRow
            {editor}
            group={row.group}
            open={!closed.has(id)}
            renaming={renamingId === id}
            onrename={(name) => rename(row, name)}
            onstartrename={() => (renamingId = id)}
            ontoggle={() => (closed.has(id) ? closed.delete(id) : closed.add(id))}
            onpick={() => onactivategroup(id)}
            drag={dragHandlers(row)}
          />
        {/if}
      </li>
    {/each}
  </ul>

  <footer>
    <button
      class="icon"
      onclick={() => active && makeGroup(active)}
      disabled={!active || active.group !== null}
      title="Put the layer in a group of its own, to blend, hide, lock and move with the layers dragged in after it"
    >
      <svg viewBox="0 0 16 16"><path d="M1.5 4.5v8h13v-7H7.5L6 4H1.5z" /></svg>
    </button>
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
    <button
      class="icon"
      onclick={remove}
      disabled={group ? membersOf(group.id).length === $editor.map.layers.length : $editor.map.layers.length <= 1 || !active}
      title={group ? "Delete group and its layers" : "Delete layer"}
    >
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
    background: var(--bg-panel);
    border-bottom: 1px solid var(--divider);
    color: var(--text);
    font-size: 12px;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 20px;
    padding: 5px 6px 5px 10px;
    color: var(--text-strong);
    font-size: 11px;
    font-weight: 600;
    border-bottom: 1px solid var(--divider);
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
    background: var(--bg-hover);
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
    max-height: 50vh;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
    border-top: 1px solid var(--divider);
  }

  li {
    display: flex;
    align-items: center;
    padding-right: 6px;
    border-bottom: 1px solid var(--bg-raised);
    box-shadow: inset 0 0 0 transparent;
  }

  /* A group's layers sit in from its row, along a line that marks where the group ends. */
  li.grouped {
    padding-left: 12px;
    background-image: linear-gradient(to right, transparent 5px, var(--bg-hover) 5px 6px, transparent 6px);
  }

  li.hidden-by-group {
    color: var(--text-dim);
  }

  li.active {
    background-color: var(--bg-hover);
  }

  li.arrived {
    animation: arrive 1.5s ease-out;
  }

  @keyframes arrive {
    from {
      background-color: color-mix(in srgb, var(--accent) 45%, transparent);
    }
  }

  li.dragging {
    opacity: 0.6;
  }

  li.dragging,
  li.dragging :global(*) {
    cursor: grabbing;
  }

  /* A dragged row lands above its target when moving up the stack and below it when moving down. */
  li.drop-above {
    box-shadow: inset 0 2px 0 var(--accent);
  }

  li.drop-below {
    box-shadow: inset 0 -2px 0 var(--accent);
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: 2px;
    padding: 4px 6px;
    border-top: 1px solid var(--divider);
  }
</style>
