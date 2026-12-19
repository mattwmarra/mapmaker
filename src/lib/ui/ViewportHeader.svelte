<script lang="ts">
  import type { Snippet } from "svelte";
  import { analysis } from "$lib/analysis/analysis.svelte";
  import { flowViewAction } from "$lib/analysis/analysisActions";
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import { outsideMap } from "$lib/canvas/outsideMap.svelte";
  import GridMenu from "$lib/grid/GridMenu.svelte";
  import type { Editor } from "$lib/map/editor";
  import TraceMenu from "$lib/trace/TraceMenu.svelte";
  import { terrainOverlay } from "$lib/traits/terrainView.svelte";
  import { sightLines } from "$lib/walls/sightLines.svelte";
  import Dropdown from "./Dropdown.svelte";
  import type { Mode } from "./modes";

  interface Props {
    editor: Editor;
    // The mode in use, which is a borrowed one while its key is held.
    mode: Mode;
    snapping: boolean;
    onsnapping: (snapping: boolean) => void;
    // Settings for the current mode's tool, which lead the bar.
    children?: Snippet;
  }

  let { editor, mode, snapping, onsnapping, children }: Props = $props();
</script>

<!-- Docked above the canvas like Photoshop's options bar: the tool's settings, then the view's at the far end. -->
<div class="header">
  <div class="tool">
    {@render children?.()}
  </div>
  <div class="view">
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
    <GridMenu {editor} />
  </div>
</div>

<style>
  .header {
    position: relative;
    z-index: 5;
    display: flex;
    align-items: flex-start;
    gap: 6px;
    min-height: 28px;
    padding: 4px 6px;
    background: var(--bg-panel);
    border-bottom: 1px solid var(--divider);
    color: var(--text);
    font-size: 12px;
  }

  .tool,
  .view {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 28px;
  }

  /* A narrow window wraps the tool's settings onto more rows rather than running them under the panels. */
  .tool {
    flex: 1;
    flex-wrap: wrap;
    min-width: 0;
  }

  .tool > :global(*) {
    flex-wrap: wrap;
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
