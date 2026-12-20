<script lang="ts">
  import ArtButton from "$lib/assets/ArtButton.svelte";
  import type { ArtPick } from "$lib/assets/artPick.svelte";
  import { pathsTab } from "$lib/assets/tabs";
  import NumberField from "$lib/ui/NumberField.svelte";
  import type { PathSettings } from "./pathTool";

  interface Props {
    settings: PathSettings;
    art: ArtPick;
  }

  let { settings = $bindable(), art }: Props = $props();

  const setWidth = (width: number) => (settings.width = width);
</script>

<div class="path-bar">
  <ArtButton
    {art}
    tab={pathsTab}
    placeholder="Pick path art"
    message={art.asset ? "Pick art to draw paths with." : "No path art selected. Pick some to draw with."}
  />
  <div class="field" title="How wide the path is">
    <span>Width</span>
    <NumberField value={settings.width} min={0.25} max={16} step={0.25} logarithmic oninput={setWidth} onchange={setWidth} />
    <span class="unit">sq</span>
  </div>
  <button
    class="toggle"
    class:on={settings.smooth}
    aria-pressed={settings.smooth}
    title="Curve through the points rather than run straight between them"
    onclick={() => (settings.smooth = !settings.smooth)}
  >
    Smooth
  </button>
  <button
    class="toggle"
    class:on={settings.fadeEnds}
    aria-pressed={settings.fadeEnds}
    title="Fade the path in and out over its ends, so it blends into the ground"
    onclick={() => (settings.fadeEnds = !settings.fadeEnds)}
  >
    Fade ends
  </button>
  <button
    class="toggle"
    class:on={settings.blocksLight}
    aria-pressed={settings.blocksLight}
    title="Paths drawn cast shadows from local lights, like a wall along them"
    onclick={() => (settings.blocksLight = !settings.blocksLight)}
  >
    Blocks light
  </button>
</div>

<style>
  .path-bar {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 8px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    box-sizing: border-box;
  }

  .field :global(input) {
    width: 44px;
    padding: 2px 4px;
  }

  .unit {
    opacity: 0.6;
  }

  .toggle {
    height: 28px;
    padding: 0 8px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  .toggle.on {
    background: var(--bg-active);
    border-color: var(--border-active);
    color: var(--text-strong);
  }
</style>
