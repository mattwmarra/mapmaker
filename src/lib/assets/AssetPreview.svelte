<script lang="ts">
  import AssetThumb from "./AssetThumb.svelte";
  import type { FoundAsset } from "./library";

  interface Props {
    asset: FoundAsset;
    // The hovered cell, which the preview sits beside.
    box: DOMRect;
  }

  let { asset, box }: Props = $props();

  let width = $state(0);
  let height = $state(0);
  // Beside the cell, on whichever side has room, so it never covers the cell being looked at.
  const left = $derived(box.right + 6 + width > window.innerWidth ? Math.max(0, box.left - 6 - width) : box.right + 6);
  const top = $derived(Math.max(0, Math.min(box.top, window.innerHeight - height)));
  const fileName = $derived(asset.source.split(/[\\/]/).at(-1));
</script>

<div
  class="preview"
  role="tooltip"
  bind:clientWidth={width}
  bind:clientHeight={height}
  style:left="{left}px"
  style:top="{top}px"
>
  <!-- Thumbnails are made at 128 pixels, so they are shown at that size rather than blown up. -->
  <span class="image"><AssetThumb path={asset.path} /></span>
  <strong>{asset.name}</strong>
  <span>{fileName}</span>
  {#if asset.folder}<span>{asset.folder}</span>{/if}
  {#if asset.size}<span>{asset.size} squares</span>{/if}
</div>

<style>
  .preview {
    position: fixed;
    z-index: 30;
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 200px;
    padding: 8px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
    color: var(--text-dim);
    font-size: 11px;
    pointer-events: none;
    overflow-wrap: anywhere;
  }

  .image {
    align-self: center;
    width: 128px;
    height: 128px;
    margin-bottom: 4px;
  }

  strong {
    color: var(--text-strong);
    font-weight: 600;
  }
</style>
