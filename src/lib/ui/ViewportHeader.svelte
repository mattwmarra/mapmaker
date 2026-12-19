<script lang="ts">
  import type { Snippet } from "svelte";
  import { analysis } from "$lib/analysis/analysis.svelte";
  import { flowViewAction } from "$lib/analysis/analysisActions";
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import { outsideMap } from "$lib/canvas/outsideMap.svelte";
  import type { Editor } from "$lib/map/editor";
  import TraceMenu from "$lib/trace/TraceMenu.svelte";
  import { terrainOverlay } from "$lib/traits/terrainView.svelte";
  import { sightLines } from "$lib/walls/sightLines.svelte";
  import Dropdown from "./Dropdown.svelte";
  import ModeBar from "./ModeBar.svelte";
  import type { Mode } from "./modes";

  interface Props {
    editor: Editor;
    // The mode in use, which is a borrowed one while its key is held.
    mode: Mode;
    chosenMode: Mode;
    snapping: boolean;
    onmode: (mode: Mode) => void;
    onsnapping: (snapping: boolean) => void;
    // Settings for the current mode's tool, shown after the mode controls.
    children?: Snippet;
  }

  let { editor, mode, chosenMode, snapping, onmode, onsnapping, children }: Props = $props();
</script>

<!-- Floats over the canvas like Blender's viewport header. -->
<div class="header">
  <ModeBar chosen={chosenMode} active={mode} {onmode} />
  <!-- Scattering places at random on purpose and lights are drawn freehand, so neither snaps. -->
  {#if mode === "place" || mode === "edit" || mode === "paint" || mode === "structure" || mode === "path"}
    <button
      class="toggle"
      class:on={snapping}
      onclick={() => onsnapping(!snapping)}
      title={hotkeys.title("Snap to grid", "grid.snap")}
      aria-pressed={snapping}
    >
      <svg viewBox="0 0 16 16">
        <path d="M3 2v6a5 5 0 0 0 10 0V2h-3v6a2 2 0 0 1-4 0V2z" />
        <path d="M3 5h3M10 5h3" />
      </svg>
    </button>
  {/if}
  <Dropdown
    label="Show"
    title="Overlays that help check the map, in every mode"
    lit={sightLines.shown || terrainOverlay.shown || analysis.flowShown || !outsideMap.shown}
  >
    <label class="row" title="Whatever hangs past the map's edge, such as stamps and paths. Hide it to see the map as it exports">
      <input type="checkbox" bind:checked={outsideMap.shown} />
      Outside the map
    </label>
    <label class="row" title="Sight walls and doors, in every mode">
      <input type="checkbox" bind:checked={sightLines.shown} />
      Sight walls
    </label>
    <label class="row" title="Red blocks movement, blue is difficult and orange a hazard. A pie in the corner marks cover">
      <input type="checkbox" bind:checked={terrainOverlay.shown} />
      Terrain
    </label>
    <label class="row" title={hotkeys.title("How the rooms connect", "view.flow")}>
      <input type="checkbox" checked={analysis.flowShown} onchange={flowViewAction.run} />
      Room connections
    </label>
  </Dropdown>
  <TraceMenu {editor} />
  {@render children?.()}
</div>

<style>
  .header {
    position: absolute;
    top: 8px;
    left: 8px;
    /* Leaves room for the grid button in the corner; a long bar wraps under itself instead of running over it. */
    right: 56px;
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    pointer-events: none;
    align-items: center;
    gap: 6px;
    color: var(--text);
    font-size: 12px;
  }

  .header > :global(*) {
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.35);
    pointer-events: auto;
  }

  .toggle {
    display: grid;
    place-items: center;
    width: 30px;
    height: 28px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
  }

  .toggle.on {
    background: var(--bg-active);
    border-color: var(--border-active);
    color: var(--text-strong);
  }

  svg {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linejoin: round;
  }
</style>
