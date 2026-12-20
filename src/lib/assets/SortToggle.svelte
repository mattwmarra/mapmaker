<script lang="ts">
  import type { AssetSort } from "./recent";
  import { recentAssets } from "./recent.svelte";

  // Relevance is only offered while there are words to rank by.
  let { searching }: { searching: boolean } = $props();

  const sort = $derived(recentAssets.sortFor(searching));

  function choose(next: AssetSort) {
    if (searching) recentAssets.relevance = false;
    recentAssets.setSort(next);
  }
</script>

<div class="sort" role="group" aria-label="Sort assets">
  {#if searching}
    <button
      class:on={sort === "relevance"}
      aria-pressed={sort === "relevance"}
      title="Best matches first"
      onclick={() => (recentAssets.relevance = true)}
    >
      Relevance
    </button>
  {/if}
  <button class:on={sort === "name"} aria-pressed={sort === "name"} title="Sort by name" onclick={() => choose("name")}>
    A-Z
  </button>
  <button
    class:on={sort === "recent"}
    aria-pressed={sort === "recent"}
    title="Recently used first, from every source"
    onclick={() => choose("recent")}
  >
    Recent
  </button>
</div>

<style>
  .sort {
    display: flex;
    flex: none;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  button {
    padding: 2px 6px;
    background: none;
    border: none;
    border-radius: 3px;
    color: inherit;
    font: inherit;
    font-size: 12px;
  }

  button.on {
    background: var(--bg-active);
    color: var(--text-strong);
  }
</style>
