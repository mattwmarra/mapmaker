<script lang="ts">
  import Spinner from "$lib/ui/Spinner.svelte";
  import { thumbnailUrl } from "./library";

  interface Props {
    path: string;
    // Cover crops to fill a swatch; contain shows the whole image.
    fit?: "contain" | "cover";
    lazy?: boolean;
  }

  let { path, fit = "contain", lazy = false }: Props = $props();

  // The app makes thumbnails on first ask, which takes a moment for a large image, so the spinner shows that one is
  // coming. Kept by address, so picking other art shows the spinner again.
  let loadedSrc = $state<string | null>(null);
  const src = $derived(thumbnailUrl(path));
</script>

<span class="thumb">
  <img
    {src}
    alt=""
    draggable="false"
    loading={lazy ? "lazy" : "eager"}
    style:object-fit={fit}
    class:loaded={loadedSrc === src}
    onload={() => (loadedSrc = src)}
    onerror={() => (loadedSrc = src)}
  />
  {#if loadedSrc !== src}
    <Spinner />
  {/if}
</span>

<style>
  .thumb {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
  }

  img,
  .thumb > :global(.spinner) {
    grid-area: 1 / 1;
  }

  img {
    width: 100%;
    height: 100%;
    opacity: 0;
  }

  img.loaded {
    opacity: 1;
  }
</style>
