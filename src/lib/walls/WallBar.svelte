<script lang="ts">
  import type { WallKind } from "./walls";

  interface Props {
    drawing: WallKind;
    // The selected door's state, or null when no door is selected.
    doorOpen: boolean | null;
    ondrawing: (drawing: WallKind) => void;
    ondooropen: (open: boolean) => void;
  }

  let { drawing, doorOpen, ondrawing, ondooropen }: Props = $props();
</script>

<div class="wall-bar">
  <div class="group">
    <button
      class:on={drawing === "wall"}
      aria-pressed={drawing === "wall"}
      title="Click to add points. Double-click or Enter finishes, clicking the first point closes the wall, Esc cancels."
      onclick={() => ondrawing("wall")}
    >
      Wall
    </button>
    <button
      class:on={drawing === "door"}
      aria-pressed={drawing === "door"}
      title="Drag from one end of the door to the other"
      onclick={() => ondrawing("door")}
    >
      Door
    </button>
  </div>

  {#if doorOpen !== null}
    <div class="group editing" title="Whether a virtual tabletop starts the door open">
      <button class:on={!doorOpen} aria-pressed={!doorOpen} onclick={() => ondooropen(false)}>Closed</button>
      <button class:on={doorOpen} aria-pressed={doorOpen} onclick={() => ondooropen(true)}>Open</button>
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
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 5px;
    box-sizing: border-box;
  }

  .group.editing {
    border-color: #d9a441;
  }

  .group button {
    height: 100%;
    padding: 0 8px;
    background: none;
    border: none;
    border-radius: 4px;
    color: inherit;
    font: inherit;
  }

  .group button.on {
    background: #d9a441;
    color: #1b1d22;
  }
</style>
