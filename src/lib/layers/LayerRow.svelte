<script lang="ts">
  import type { HTMLButtonAttributes } from "svelte/elements";
  import { updateLayer } from "$lib/map/commands";
  import type { Layer } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import MaskThumb from "$lib/masks/MaskThumb.svelte";
  import { masking } from "$lib/masks/masking.svelte";
  import Spinner from "$lib/ui/Spinner.svelte";
  import EyeToggle from "./EyeToggle.svelte";
  import { kindNames } from "./kindNames";
  import LayerIcon from "./LayerIcon.svelte";
  import LockToggle from "./LockToggle.svelte";
  import RowName from "./RowName.svelte";

  interface Props {
    editor: Editor;
    layer: Layer;
    // Undefined until the canvas has drawn it.
    thumbnail: string | undefined;
    // The map's width over its height.
    aspect: number;
    renaming: boolean;
    onrename: (name: string | null) => void;
    onstartrename: () => void;
    onactivate: (id: string) => void;
    // Pointer handlers that drag the row through the stack.
    drag: HTMLButtonAttributes;
  }

  let { editor, layer, thumbnail, aspect, renaming, onrename, onstartrename, onactivate, drag }: Props = $props();
</script>

<EyeToggle shown={layer.visible} what="layer" onclick={() => editor.run(updateLayer(layer.id, { visible: !layer.visible }))} />
<button
  class="body"
  onclick={() => {
    // As in Photoshop, clicking the layer rather than its mask goes back to working on the layer.
    masking.layerId = null;
    onactivate(layer.id);
  }}
  ondblclick={onstartrename}
  {...drag}
>
  <span class="thumb" style:aspect-ratio={aspect}>
    {#if thumbnail}
      <img src={thumbnail} alt="" draggable="false" />
    {:else}
      <Spinner />
    {/if}
  </span>
  <RowName name={layer.name} {renaming} {onrename} />
  {#if layer.kind === "labels" && layer.gmOnly}
    <span class="gm" title="Left out of exported images">GM</span>
  {/if}
  <span class="kind" title={kindNames[layer.kind]}><LayerIcon kind={layer.kind} /></span>
</button>
{#if layer.mask}
  <MaskThumb {editor} layerId={layer.id} mask={layer.mask} {onactivate} />
{/if}
<LockToggle locked={layer.locked} what="layer" onclick={() => editor.run(updateLayer(layer.id, { locked: !layer.locked }))} />

<style>
  .body {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 5px 8px;
    background: none;
    border: none;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  .thumb {
    display: grid;
    place-items: center;
    flex: none;
    height: 30px;
    max-width: 48px;
    overflow: hidden;
    border: 1px solid var(--border-strong);
    /* Checkerboard, so empty parts of a layer read as transparent. */
    background: repeating-conic-gradient(#9a9a9a 0 25%, #d0d0d0 0 50%) 0 0 / 8px 8px;
  }

  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .kind {
    display: grid;
    flex: none;
    opacity: 0.55;
  }

  .gm {
    flex: none;
    padding: 0 3px;
    border: 1px solid var(--accent);
    border-radius: 3px;
    color: var(--accent);
    font-size: 10px;
    font-weight: 600;
  }
</style>
