<script lang="ts">
  import type { Pick } from "$lib/assets/pick";
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import { loadOutlines } from "$lib/lighting/outlines";
  import { addWalls, together, updateDropShadow, updateStamps, type StampProps } from "$lib/map/commands";
  import type { Editor } from "$lib/map/editor";
  import { onStampLayers } from "$lib/stamps/stampLayers";
  import { swapArt } from "$lib/swap/swap";
  import StampTraits from "$lib/traits/StampTraits.svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import { outlineWalls } from "$lib/walls/walls";
  import { selectedStamps, type Selection } from "./selection";
  import { mirrored } from "./transform";

  interface Props {
    editor: Editor;
    selection: Selection;
    // The art Swap puts in place of the selected stamps'.
    picked: Pick | null;
    snap: boolean;
  }

  let { editor, selection, picked, snap }: Props = $props();

  // With several stamps selected the fields show the first one; changing a field sets it on all of them.
  // Copies, because edits change stamps in place and Svelte only sees a new value as a change, so a stamp hung on a
  // wall from its traits would keep showing its old rotation.
  const stamps = $derived(selectedStamps($editor.map, $selection.ids).map((s) => ({ ...s })));
  const first = $derived(stamps[0]);
  // The layers holding the selection. A stamp only casts a drop shadow when its layer draws one.
  const stampLayers = $derived(
    $editor.map.layers.flatMap((l) => (l.kind === "stamps" && l.stamps.some((s) => $selection.ids.has(s.id)) ? [l] : [])),
  );
  const castsShadow = $derived(stamps.every((s) => s.dropShadow) && stampLayers.every((l) => l.dropShadow.on));

  function changesFor(change: Partial<StampProps>) {
    const changes = new Map(stamps.map((s) => [s.id, change]));
    return onStampLayers((layerId) => updateStamps(layerId, changes));
  }

  function preview(change: Partial<StampProps>) {
    editor.preview(changesFor(change));
  }

  function commit(change: Partial<StampProps>) {
    editor.preview(changesFor(change));
    editor.commitPreview();
  }

  function flip() {
    const flipped = mirrored(stamps);
    editor.run(onStampLayers((layerId) => updateStamps(layerId, flipped)));
  }

  // Asking a stamp for a shadow turns on its layer's, as one undo step, or the box would do nothing.
  function castShadow(on: boolean) {
    if (!on) return commit({ dropShadow: false });
    const layersOff = stampLayers.filter((l) => !l.dropShadow.on).map((l) => updateDropShadow(l.id, { on: true }));
    editor.run(together([changesFor({ dropShadow: true }), ...layersOff]));
  }

  async function traceSightWalls() {
    editor.run(addWalls(outlineWalls(await loadOutlines(stamps.filter((s) => s.blocksLight)))));
  }

  const degrees = (radians: number) => Math.round((radians * 180) / Math.PI);
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
</script>

{#if first}
  <section>
    <h2>{stamps.length === 1 ? "Stamp" : `${stamps.length} stamps`}</h2>
    <div class="row">
      <span>Tint</span>
      <input
        type="color"
        value={first.tint}
        oninput={(e) => preview({ tint: e.currentTarget.value })}
        onchange={(e) => commit({ tint: e.currentTarget.value })}
      />
      <button onclick={() => commit({ tint: "#ffffff" })} disabled={stamps.every((s) => s.tint === "#ffffff")}>Clear</button>
    </div>
    <div class="row">
      <span>Opacity %</span>
      <NumberField
        value={Math.round(first.opacity * 100)}
        min={0}
        max={100}
        oninput={(v) => preview({ opacity: v / 100 })}
        onchange={(v) => commit({ opacity: v / 100 })}
      />
    </div>
    <div class="row" title="Or drag the round handle above the selection: Shift snaps to 15° steps, Alt to 90°">
      <span>Rotation °</span>
      <NumberField
        value={degrees(first.rotation)}
        oninput={(v) => preview({ rotation: radians(v) })}
        onchange={(v) => commit({ rotation: radians(v) })}
      />
    </div>
    <div class="row">
      <span>Scale %</span>
      <NumberField
        value={Math.round(first.scale * 100)}
        logarithmic
        min={1}
        max={2000}
        oninput={(v) => preview({ scale: v / 100 })}
        onchange={(v) => commit({ scale: v / 100 })}
      />
    </div>
    <div class="row">
      <button class="wide" onclick={flip} title={hotkeys.title("Flip horizontally", "selection.flip")}>Flip</button>
      <button
        class="wide"
        onclick={() => picked && swapArt(editor, [...$selection.ids], picked)}
        disabled={!picked}
        title={picked
          ? hotkeys.title("Replace the art with the asset or group picked in the browser", "selection.swapArt")
          : "Pick an asset or group in the browser to swap in"}
      >
        Swap art
      </button>
    </div>
    <label class="row" title="Casts a shadow from local lights, from the outline of the image">
      <input type="checkbox" checked={stamps.every((s) => s.blocksLight)} onchange={(e) => commit({ blocksLight: e.currentTarget.checked })} />
      <span>Blocks light</span>
    </label>
    <label class="row" title="Casts the layer's drop shadow, turning it on for the layer. Turn off for images with a shadow drawn in">
      <input type="checkbox" checked={castsShadow} onchange={(e) => castShadow(e.currentTarget.checked)} />
      <span>Cast drop shadow</span>
    </label>
    <div class="row">
      <button
        class="wide"
        onclick={traceSightWalls}
        disabled={!stamps.some((s) => s.blocksLight)}
        title="Adds a wall around the outline of each stamp that blocks light, to edit in Structure mode"
      >
        Trace sight wall
      </button>
    </div>
    <StampTraits {editor} {stamps} {snap} />
  </section>
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    background: var(--bg-panel);
    border-bottom: 1px solid var(--divider);
    color: var(--text);
    font-size: 12px;
  }

  h2 {
    margin: 0 0 2px;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    opacity: 0.7;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .row span {
    flex: 1;
  }

  input[type="color"] {
    width: 40px;
    height: 26px;
    padding: 0 2px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  button {
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 4px 8px;
  }

  button:disabled {
    opacity: 0.4;
  }

  .wide {
    flex: 1;
  }
</style>
