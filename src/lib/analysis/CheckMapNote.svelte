<script lang="ts">
  import { onMount } from "svelte";
  import { blockingStamps, loadOutlines } from "$lib/lighting/outlines";
  import type { MapDocument } from "$lib/map/document";
  import { analysis } from "./analysis.svelte";
  import { checkMap } from "./checks";

  interface Props {
    map: MapDocument;
    // Closes the export dialog, so the map and the list of checks can be seen.
    onreview: () => void;
  }

  let { map, onreview }: Props = $props();

  let count = $state(0);

  onMount(() => {
    loadOutlines(blockingStamps(map))
      .catch(() => [])
      .then((outlines) => (count = checkMap(map, outlines).length));
  });

  function review() {
    analysis.checking = true;
    onreview();
  }
</script>

{#if count > 0}
  <div class="check">
    <span>Map checks found {count} {count === 1 ? "thing" : "things"} to look at</span>
    <button type="button" onclick={review}>Review…</button>
  </div>
{/if}

<style>
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
    color: #e0c48c;
  }

  span {
    flex: 1;
  }

  button {
    background: #24272e;
    border: 1px solid #3a3e47;
    border-radius: 4px;
    color: #d6d8dc;
    font: inherit;
    padding: 3px 10px;
  }
</style>
