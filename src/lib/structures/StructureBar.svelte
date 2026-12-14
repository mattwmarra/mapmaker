<script lang="ts">
  import { floorsTab } from "$lib/assets/tabs";
  import type { Brush } from "$lib/brush/brush";
  import BrushBar from "$lib/brush/BrushBar.svelte";
  import FloorBar from "$lib/floors/FloorBar.svelte";
  import type { Editor } from "$lib/map/editor";
  import type { ShapeKind } from "$lib/shapes/shapes";
  import NumberField from "$lib/ui/NumberField.svelte";
  import WallBar from "$lib/walls/WallBar.svelte";
  import type { Join } from "./joining";
  import type { StructureMode, StructureTool } from "./structureMode.svelte";

  interface Props {
    mode: StructureMode;
    editor: Editor;
    brush: Brush;
    ontool: (tool: StructureTool) => void;
  }

  let { mode, editor, brush, ontool }: Props = $props();

  const tools: { id: StructureTool; label: string; title: string }[] = [
    {
      id: "select",
      label: "Select",
      title: "Click a room, door or window to edit its structure. Drag a room to move it, or its handles to resize it.",
    },
    { id: "room", label: "Room", title: "Draw a room. One touching a structure joins it." },
    { id: "door", label: "Door", title: "Click a wall to put a door in it." },
    { id: "window", label: "Window", title: "Click a wall to put a window in it. Light and sight pass through it." },
    { id: "floor", label: "Floor", title: "Paint floor patterns with no walls, such as paths and yards." },
    { id: "walls", label: "Sight walls", title: "Draw walls and doors that only block sight, with no art." },
  ];

  const shapes: { id: ShapeKind; label: string; title: string }[] = [
    { id: "rectangle", label: "Rectangle", title: "Drag corner to corner. Shift makes a square." },
    { id: "ellipse", label: "Ellipse", title: "Drag corner to corner. Shift makes a circle." },
    {
      id: "polygon",
      label: "Polygon",
      title:
        "Click to add points. Double-click, Enter or clicking the first point finishes, Backspace takes back a point, " +
        "Esc cancels.",
    },
    {
      id: "corridor",
      label: "Corridor",
      title: "Click points along the path. Double-click or Enter finishes, Backspace takes back a point, Esc cancels.",
    },
  ];

  const joins: { id: Join | "ask"; label: string; title: string }[] = [
    { id: "ask", label: "Ask", title: "Ask each time a new room touches others." },
    { id: "door", label: "Door", title: "Put a door into each room a new room touches." },
    { id: "wall", label: "Wall", title: "Join with a solid wall." },
    { id: "open", label: "Open", title: "Open a new room into the rooms it touches, as one room, for L-shapes and alcoves." },
  ];
</script>

<div class="structure-bar">
  <div class="group">
    {#each tools as tool (tool.id)}
      <button class:on={mode.tool === tool.id} aria-pressed={mode.tool === tool.id} title={tool.title} onclick={() => ontool(tool.id)}>
        {tool.label}
      </button>
    {/each}
  </div>

  {#if mode.tool === "room"}
    <div class="group">
      {#each shapes as shape (shape.id)}
        <button
          class:on={mode.shape === shape.id}
          aria-pressed={mode.shape === shape.id}
          title={shape.title}
          onclick={() => (mode.shape = shape.id)}
        >
          {shape.label}
        </button>
      {/each}
    </div>
    {#if mode.shape === "corridor"}
      <div class="width" title="Corridor width">
        <span>Width</span>
        <NumberField
          value={mode.corridorWidth}
          min={0.5}
          max={10}
          step={0.5}
          onchange={(width) => (mode.corridorWidth = width)}
        />
        <span class="unit">sq</span>
      </div>
    {/if}
    <div class="group" role="group" aria-label="When rooms touch">
      <span class="label">When rooms touch</span>
      {#each joins as join (join.id)}
        <button
          class:on={mode.whenTouching === join.id}
          aria-pressed={mode.whenTouching === join.id}
          title={join.title}
          onclick={() => (mode.whenTouching = join.id)}
        >
          {join.label}
        </button>
      {/each}
    </div>
    <span class="art" title="Floor and wall art for the next room. Pick them in Assets.">
      {mode.floor.name ?? "No floor"} · {mode.wall.name ?? "Plain walls"}
    </span>
  {:else if mode.tool === "door"}
    <span class="art" title="Door art for new doors. Pick it in Assets.">{mode.door.name ?? "Opening only"}</span>
  {:else if mode.tool === "window"}
    <span class="art" title="Window art for new windows. Pick it in Assets.">{mode.window.name ?? "Plain pane"}</span>
  {:else if mode.tool === "floor"}
    <FloorBar bind:settings={mode.floorSettings} tab={floorsTab} pattern={mode.ground} />
    {#if mode.floorSettings.drawing === "brush"}
      <BrushBar {brush} />
    {/if}
  {:else if mode.tool === "walls"}
    <WallBar {editor} selection={mode.wallSelection} bind:settings={mode.wallSettings} />
  {/if}

  {#if mode.notice}
    <span class="notice" role="status">{mode.notice}</span>
  {/if}
</div>

<style>
  .structure-bar {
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

  .art {
    max-width: 280px;
    overflow: hidden;
    padding: 0 8px;
    line-height: 28px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .width {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 8px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 5px;
    box-sizing: border-box;
  }

  .width :global(input) {
    width: 40px;
    padding: 2px 4px;
  }

  .unit {
    opacity: 0.6;
  }

  .label {
    padding: 0 6px 0 8px;
    opacity: 0.6;
    white-space: nowrap;
  }

  .notice {
    max-width: 360px;
    color: #d9a441;
    font-size: 12px;
  }
</style>
