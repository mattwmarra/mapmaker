<script lang="ts">
  import { assetUrl, type AssetKind } from "$lib/assets/library";
  import PickerWindow from "$lib/assets/PickerWindow.svelte";
  import { structureTabs } from "$lib/assets/tabs";
  import { setStructures } from "$lib/map/commands";
  import type { Look, Structure, StructureDoor } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import type { StructureMode, StructureTool } from "./structureMode.svelte";
  import type { StructureSelection } from "./structureSelection";

  interface Props {
    editor: Editor;
    layerId: string;
    mode: StructureMode;
    selection: StructureSelection;
    // In Edit mode the panel shows for whatever is selected, whichever Structure tool was last used.
    editing: boolean;
    // How big picked art lands, as the asset browser's scale sets it.
    scale: number;
    // Opens the asset browser on the kind of art to pick.
    onkind: (kind: AssetKind) => void;
    ontool: (tool: StructureTool) => void;
  }

  let { editor, layerId, mode, selection, editing, scale, onkind, ontool }: Props = $props();

  // A pick asked for from the right-click menu opens where the menu entry was clicked, which is where the last pointer
  // press landed. Kept out of state, so the picker stays put while it is used.
  let pointer = { x: 0, y: 0 };
  let opened = $state<{ kind: AssetKind; x: number; y: number } | null>(null);
  const picker = $derived(opened ?? (mode.picking ? { kind: mode.picking, ...pointer } : null));

  function openPicker(kind: AssetKind, event: MouseEvent & { currentTarget: HTMLButtonElement }) {
    const box = event.currentTarget.getBoundingClientRect();
    opened = { kind, x: box.left, y: box.bottom + 4 };
  }

  function closePicker() {
    opened = null;
    mode.picking = null;
  }

  function pickerMessage(kind: AssetKind) {
    if (kind !== "patterns") return `Pick ${kind === "walls" ? "wall" : kind === "doors" ? "door" : "window"} art.`;
    return $selection.picked?.roomId ? "Pick a floor for the room." : "Pick a floor for every room.";
  }
  const structure = $derived.by(() => {
    const layer = $editor.map.layers.find((l) => l.id === layerId);
    const picked = $selection.picked;
    return layer?.kind === "structure" && picked ? layer.structures.find((s) => s.id === picked.structureId) : undefined;
  });

  const pickedFloor = $derived(structure?.rooms.find((r) => r.id === $selection.picked?.roomId)?.floor ?? null);

  function floorAll(floor: Look) {
    if (structure) change({ ...structure, rooms: structure.rooms.map((r) => ({ ...r, floor })) });
  }

  function change(next: Structure) {
    const layer = editor.map.layers.find((l) => l.id === layerId);
    if (layer?.kind !== "structure") return;
    editor.run(setStructures(layerId, layer.structures.map((s) => (s.id === next.id ? next : s))));
  }

  function changeDoor(id: string, changes: Partial<StructureDoor>) {
    if (!structure) return;
    change({ ...structure, doors: structure.doors.map((d) => (d.id === id ? { ...d, ...changes } : d)) });
  }

  function pickRoom(roomId: string) {
    if (!structure) return;
    selection.set({ structureId: structure.id, roomId, openingId: null });
    onkind("patterns");
  }

  function pickFloor(roomId: string, event: MouseEvent & { currentTarget: HTMLButtonElement }) {
    if (!structure) return;
    selection.set({ structureId: structure.id, roomId, openingId: null });
    openPicker("patterns", event);
  }

  // Says which room, door or window the panel's changes land on.
  const pickedName = $derived.by(() => {
    const picked = $selection.picked;
    if (!structure || !picked) return null;
    const room = structure.rooms.findIndex((r) => r.id === picked.roomId);
    if (room >= 0) return `Room ${room + 1}`;
    const door = structure.doors.findIndex((d) => d.id === picked.openingId);
    if (door >= 0) return `Door ${door + 1}`;
    const pane = structure.windows.findIndex((w) => w.id === picked.openingId);
    return pane >= 0 ? `Window ${pane + 1}` : null;
  });

  function pickOpening(openingId: string) {
    if (!structure) return;
    selection.set({ structureId: structure.id, roomId: null, openingId });
  }

  function removeStructure() {
    if (!structure) return;
    selection.set({ structureId: structure.id, roomId: null, openingId: null });
    mode.deleteSelected(layerId);
  }
</script>

{#snippet art(look: Look | null, empty: string)}
  {#if look}
    <img src={assetUrl(look.asset)} alt="" draggable="false" />
  {:else}
    <span class="empty">{empty}</span>
  {/if}
{/snippet}

<svelte:window onpointerdowncapture={(event) => (pointer = { x: event.clientX, y: event.clientY })} />

<!-- Kept out of the way while rooms are being drawn, and shown once one is picked to work on. -->
{#if structure && (editing || mode.tool !== "room")}
  <!-- Floats over the canvas like Blender's sidebar, so the map stays in view while the structure changes. -->
  <aside class="structure-editor" aria-label="Structure">
    <header>
      <h2>Structure{#if pickedName}<span class="picked-name"> - {pickedName}</span>{/if}</h2>
      <button class="danger" title="Delete the structure" onclick={removeStructure}>Delete</button>
      <button class="icon" title="Done (Esc)" onclick={() => selection.set(null)}>×</button>
    </header>

    <div class="art-row">
      <button class="art" title="Pick wall art" onclick={(event) => openPicker("walls", event)}>
        <span class="label">Walls</span>
        {@render art(structure.wall, "Plain")}
      </button>
      <button class="art" title="Pick door art" onclick={(event) => openPicker("doors", event)}>
        <span class="label">Doors</span>
        {@render art(structure.door, "Opening")}
      </button>
      <button class="art" title="Pick window art" onclick={(event) => openPicker("windows", event)}>
        <span class="label">Windows</span>
        {@render art(structure.window, "Pane")}
      </button>
    </div>

    <h3>Rooms</h3>
    <ul>
      {#each structure.rooms as room, i (room.id)}
        <li class:picked={$selection.picked?.roomId === room.id}>
          <button class="thumb" title="Pick this room's floor" onclick={(event) => pickFloor(room.id, event)}>
            {@render art(room.floor, "+")}
          </button>
          <button class="row" title="Select the room" onclick={() => pickRoom(room.id)}>Room {i + 1}</button>
          <button
            class:on={room.entrance}
            title="Whether the players come in here. The flow view counts distances from entrances."
            aria-pressed={room.entrance}
            onclick={() =>
              change({ ...structure, rooms: structure.rooms.map((r) => (r.id === room.id ? { ...r, entrance: !r.entrance } : r)) })}
          >
            Entrance
          </button>
          <button
            class="icon"
            title="Delete room"
            onclick={() => {
              pickRoom(room.id);
              mode.deleteSelected(layerId);
            }}>×</button
          >
        </li>
      {/each}
    </ul>
    {#if pickedFloor && structure.rooms.length > 1}
      <button class="wide" title="Give every room the picked room's floor" onclick={() => floorAll(pickedFloor)}>
        Apply floor to all rooms
      </button>
    {/if}

    {#if structure.doors.length > 0}
      <h3>Doors</h3>
      <ul>
        {#each structure.doors as door, i (door.id)}
          <li class:picked={$selection.picked?.openingId === door.id}>
            <button class="row" onclick={() => pickOpening(door.id)}>Door {i + 1}</button>
            <button
              class="toggle"
              title="Whether a virtual tabletop starts the door open. Light passes through an open door."
              onclick={() => changeDoor(door.id, { open: !door.open, locked: false })}
            >
              {door.open ? "Open" : "Closed"}
            </button>
            <button
              class="toggle"
              class:on={door.locked}
              aria-pressed={door.locked}
              title="A locked door starts closed"
              onclick={() => changeDoor(door.id, { locked: !door.locked, open: false })}
            >
              Locked
            </button>
            <button
              class="toggle"
              class:on={door.secret}
              aria-pressed={door.secret}
              title="Players see a secret door as plain wall, and a virtual tabletop gets a wall"
              onclick={() => changeDoor(door.id, { secret: !door.secret })}
            >
              Secret
            </button>
            <button
              class="icon"
              title="Delete door"
              onclick={() => change({ ...structure, doors: structure.doors.filter((d) => d.id !== door.id) })}>×</button
            >
          </li>
        {/each}
      </ul>
    {/if}

    {#if structure.windows.length > 0}
      <h3>Windows</h3>
      <ul>
        {#each structure.windows as pane, i (pane.id)}
          <li class:picked={$selection.picked?.openingId === pane.id}>
            <button class="row" onclick={() => pickOpening(pane.id)}>Window {i + 1}</button>
            <button
              class="icon"
              title="Delete window"
              onclick={() => change({ ...structure, windows: structure.windows.filter((w) => w.id !== pane.id) })}
            >
              ×
            </button>
          </li>
        {/each}
      </ul>
    {/if}

    <footer>
      <button onclick={() => ontool("room")}>Add room</button>
      <button onclick={() => ontool("door")}>Add door</button>
      <button onclick={() => ontool("window")}>Add window</button>
    </footer>
  </aside>
{/if}

{#if picker}
  {@const kind = picker.kind}
  <PickerWindow
    x={picker.x}
    y={picker.y}
    tab={structureTabs.find((t) => t.kind === kind)!}
    message={pickerMessage(kind)}
    onchoose={(asset) => mode.choose(kind, asset, layerId, $editor.map.cellSize, scale)}
    onclose={closePicker}
  />
{/if}

<style>
  .structure-editor {
    position: absolute;
    top: 48px;
    left: 8px;
    z-index: 5;
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 270px;
    max-height: calc(100% - 64px);
    overflow: hidden auto;
    padding: 8px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.4);
    box-sizing: border-box;
    color: var(--text);
    font-size: 12px;
  }

  header,
  footer,
  li,
  .art-row {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  h2 {
    flex: 1;
  }

  h2,
  h3 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
  }

  h3 {
    margin-top: 4px;
    opacity: 0.7;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    border-radius: 3px;
  }

  li.picked {
    background: var(--bg-hover);
    box-shadow: inset 2px 0 var(--accent);
  }

  button {
    height: 26px;
    padding: 0 8px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  .row {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    background: none;
    border-color: transparent;
    text-align: left;
  }

  .toggle {
    padding: 0 5px;
  }

  .toggle.on {
    background: var(--bg-active);
    border-color: var(--border-active);
    color: var(--text-strong);
  }

  .icon {
    width: 26px;
    padding: 0;
    background: none;
    border-color: transparent;
  }

  .art {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    height: auto;
    padding: 4px;
  }

  .label {
    font-size: 11px;
    opacity: 0.7;
  }

  .art img,
  .art .empty {
    width: 100%;
    height: 28px;
    object-fit: cover;
    line-height: 28px;
  }

  .thumb {
    display: grid;
    flex: none;
    place-items: center;
    width: 26px;
    padding: 0;
    overflow: hidden;
  }

  .picked-name {
    font-weight: 400;
    opacity: 0.7;
  }

  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  footer {
    margin-top: 4px;
  }

  .wide {
    align-self: stretch;
  }

  footer button {
    flex: 1;
    padding: 0 4px;
    white-space: nowrap;
  }

  .on {
    border-color: var(--accent);
    color: var(--accent);
  }

  .danger:hover {
    border-color: #c0504d;
  }
</style>
