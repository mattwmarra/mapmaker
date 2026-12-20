<script lang="ts">
  import type { Selection } from "$lib/edit/selection";
  import { updateDoors, updateWalls, type DoorProps } from "$lib/map/commands";
  import type { Editor } from "$lib/map/editor";
  import type { WallSettings } from "./walls";

  interface Props {
    editor: Editor;
    selection: Selection;
    settings: WallSettings;
  }

  let { editor, selection, settings = $bindable() }: Props = $props();

  // Copies, because edits change walls and doors in place and Svelte only sees a new value as a change.
  const selectedWall = $derived.by(() => {
    const wall = $editor.map.walls.find((w) => $selection.ids.has(w.id));
    return wall && { ...wall };
  });
  const selectedDoor = $derived.by(() => {
    const door = $editor.map.doors.find((d) => $selection.ids.has(d.id));
    return door && { ...door };
  });
  const selected = $derived(selectedWall ?? selectedDoor);
  const blocksLight = $derived(selected ? selected.blocksLight : settings.blocksLight);

  function changeDoor(changes: Partial<DoorProps>) {
    if (selectedDoor) editor.run(updateDoors(new Map([[selectedDoor.id, changes]])));
  }

  // With a wall or door selected this changes it; otherwise it sets up the next one drawn.
  function changeBlocksLight(on: boolean) {
    if (selectedWall) editor.run(updateWalls(new Map([[selectedWall.id, { blocksLight: on }]])));
    else if (selectedDoor) changeDoor({ blocksLight: on });
    else settings.blocksLight = on;
  }
</script>

<div class="wall-bar">
  <div class="group">
    <button
      class:on={settings.drawing === "wall"}
      aria-pressed={settings.drawing === "wall"}
      title="Click to add points. Double-click or Enter finishes, clicking the first point closes the wall, Esc cancels."
      onclick={() => (settings.drawing = "wall")}
    >
      Wall
    </button>
    <button
      class:on={settings.drawing === "door"}
      aria-pressed={settings.drawing === "door"}
      title="Drag from one end of the door to the other"
      onclick={() => (settings.drawing = "door")}
    >
      Door
    </button>
  </div>

  <div class="group" class:editing={selected !== undefined} title="Whether local lights are stopped here. Global lights never are. Every wall still blocks sight in a virtual tabletop.">
    <button class:on={blocksLight} aria-pressed={blocksLight} onclick={() => changeBlocksLight(!blocksLight)}>
      Blocks light
    </button>
  </div>

  {#if selectedDoor}
    <div class="group editing" title="Whether a virtual tabletop starts the door open. Light passes through an open door.">
      <button class:on={!selectedDoor.open} aria-pressed={!selectedDoor.open} onclick={() => changeDoor({ open: false })}>Closed</button>
      <button
        class:on={selectedDoor.open}
        aria-pressed={selectedDoor.open}
        onclick={() => changeDoor({ open: true, locked: false })}
      >
        Open
      </button>
    </div>
    <div class="group editing">
      <button
        class:on={selectedDoor.locked}
        aria-pressed={selectedDoor.locked}
        title="A locked door starts closed"
        onclick={() => changeDoor({ locked: !selectedDoor.locked, open: false })}
      >
        Locked
      </button>
      <button
        class:on={selectedDoor.secret}
        aria-pressed={selectedDoor.secret}
        title="Players see a secret door as plain wall, and a virtual tabletop gets a wall"
        onclick={() => changeDoor({ secret: !selectedDoor.secret })}
      >
        Secret
      </button>
    </div>
  {/if}
</div>

<style>
  .wall-bar {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .group {
    display: flex;
    align-items: center;
    height: 28px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    box-sizing: border-box;
  }

  .group.editing {
    border-color: var(--accent);
  }

  .group button {
    height: 100%;
    padding: 0 8px;
    background: none;
    border: none;
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  .group button.on {
    background: var(--bg-active);
    color: var(--text-strong);
  }
</style>
