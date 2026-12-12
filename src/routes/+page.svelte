<script lang="ts">
  import MapCanvas from "$lib/canvas/MapCanvas.svelte";

  const cellSize = 256;
</script>

<main>
  <MapCanvas width={30 * cellSize} height={20 * cellSize} />
</main>

<style>
  :global(html, body) {
    margin: 0;
    height: 100%;
    overflow: hidden;
    background: #1b1d22;
    font-family: system-ui, sans-serif;
  }

  main {
    position: fixed;
    inset: 0;
  }
</style>
