<script lang="ts">
  import type { FloorDrawing, FloorSettings } from "./floorTool";

  interface Props {
    settings: FloorSettings;
    // The picked pattern's file name, or null before one is picked.
    patternName: string | null;
  }

  let { settings = $bindable(), patternName }: Props = $props();

  const drawings: { id: FloorDrawing; label: string; title: string }[] = [
    { id: "brush", label: "Brush", title: "Paint freehand. [ and ] shrink and grow the brush." },
    { id: "rectangle", label: "Rectangle", title: "Drag corner to corner. Shift makes a square." },
    { id: "ellipse", label: "Ellipse", title: "Drag corner to corner. Shift makes a circle." },
    {
      id: "polygon",
      label: "Polygon",
      title: "Click to add points. Double-click, Enter or clicking the first point finishes, Esc cancels.",
    },
  ];
</script>

<div class="floor-bar">
  <div class="group">
    {#each drawings as drawing (drawing.id)}
      <button
        class:on={settings.drawing === drawing.id}
        aria-pressed={settings.drawing === drawing.id}
        title={drawing.title}
        onclick={() => (settings.drawing = drawing.id)}
      >
        {drawing.label}
      </button>
    {/each}
  </div>

  <div class="group">
    <button class:on={!settings.erase} aria-pressed={!settings.erase} onclick={() => (settings.erase = false)}>Paint</button>
    <button class:on={settings.erase} aria-pressed={settings.erase} onclick={() => (settings.erase = true)}>Erase</button>
  </div>

  {#if !settings.erase}
    <span class="pattern" class:missing={!patternName}>{patternName ?? "Pick a pattern in Assets"}</span>
  {/if}
</div>

<style>
  .floor-bar {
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

  .pattern {
    max-width: 220px;
    overflow: hidden;
    padding: 0 8px;
    line-height: 28px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pattern.missing {
    opacity: 0.6;
  }
</style>
