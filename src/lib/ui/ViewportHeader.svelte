<script lang="ts">
  import type { Snippet } from "svelte";
  import { analysis } from "$lib/analysis/analysis.svelte";
  import { flowViewAction } from "$lib/analysis/analysisActions";
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import type { Editor } from "$lib/map/editor";
  import TraceMenu from "$lib/trace/TraceMenu.svelte";
  import { terrainOverlay } from "$lib/traits/terrainView.svelte";
  import { sightLines } from "$lib/walls/sightLines.svelte";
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
  <button
    class="toggle"
    class:on={sightLines.shown}
    onclick={() => (sightLines.shown = !sightLines.shown)}
    title="Show sight walls and doors in every mode"
    aria-pressed={sightLines.shown}
  >
    <svg viewBox="0 0 16 16">
      <path d="M6 3H2.5v10h11V3H10" />
      <path d="M6 3 8.5 1" />
    </svg>
  </button>
  <button
    class="toggle"
    class:on={terrainOverlay.shown}
    onclick={() => (terrainOverlay.shown = !terrainOverlay.shown)}
    title="Show terrain: red blocks movement, blue is difficult and orange a hazard. A pie in the corner marks cover"
    aria-pressed={terrainOverlay.shown}
  >
    <svg viewBox="0 0 16 16">
      <path d="M2 13 6 5l3 5 2-3 3 6z" />
    </svg>
  </button>
  <button
    class="toggle"
    class:on={analysis.flowShown}
    onclick={flowViewAction.run}
    title={hotkeys.title("Show how the rooms connect", "view.flow")}
    aria-pressed={analysis.flowShown}
  >
    <svg viewBox="0 0 16 16">
      <circle cx="3.5" cy="8" r="2" />
      <circle cx="12.5" cy="3.5" r="2" />
      <circle cx="12.5" cy="12.5" r="2" />
      <path d="M5.3 7.1 10.7 4.4M5.3 8.9l5.4 2.7M12.5 5.5v5" />
    </svg>
  </button>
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
    color: #d6d8dc;
    font-size: 13px;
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
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 5px;
    color: inherit;
  }

  .toggle.on {
    background: #d9a441;
    border-color: #d9a441;
    color: #1b1d22;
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
