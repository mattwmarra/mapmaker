<script lang="ts">
  import { updateLayer } from "$lib/map/commands";
  import type { LayerMask } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import { drawMask } from "./mask";
  import { masking } from "./masking.svelte";

  interface Props {
    editor: Editor;
    layerId: string;
    mask: LayerMask;
    onactivate: (id: string) => void;
  }

  let { editor, layerId, mask, onactivate }: Props = $props();

  // Small enough to redraw on every stroke without notice.
  const THUMB_SIZE = 48;
  const image = $derived(drawMask(mask, $editor.map, THUMB_SIZE).toDataURL());

  // As in Photoshop: a click makes the mask the target, and Shift-click turns it off and on.
  function click(event: MouseEvent) {
    event.stopPropagation();
    if (event.shiftKey) {
      editor.run(updateLayer(layerId, { mask: { ...mask, on: !mask.on } }));
      return;
    }
    onactivate(layerId);
    masking.layerId = layerId;
  }
</script>

<button
  class="mask"
  class:target={masking.layerId === layerId}
  class:off={!mask.on}
  title={`Layer mask${mask.on ? "" : " (off)"}. Click to paint on it, Shift-click to turn it ${mask.on ? "off" : "on"}.`}
  onclick={click}
>
  <img src={image} alt="" draggable="false" />
</button>

<style>
  .mask {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    height: 30px;
    max-width: 48px;
    padding: 0;
    overflow: hidden;
    background: #000000;
    border: 1px solid var(--border-strong);
  }

  .mask.target {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .mask img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  /* Photoshop crosses out a mask that is turned off. */
  .mask.off::after {
    position: absolute;
    inset: 0;
    background: linear-gradient(to top right, transparent 46%, #e05555 46% 54%, transparent 54%);
    content: "";
  }
</style>
