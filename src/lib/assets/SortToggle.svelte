<script lang="ts">
  import { recentAssets } from "./recent.svelte";
</script>

<div class="sort" role="group" aria-label="Sort assets">
  <button
    class:on={recentAssets.sort === "name"}
    aria-pressed={recentAssets.sort === "name"}
    title="Sort by name"
    onclick={() => recentAssets.setSort("name")}
  >
    A-Z
  </button>
  <button
    class:on={recentAssets.sort === "recent"}
    aria-pressed={recentAssets.sort === "recent"}
    title="Recently used first, from every source"
    onclick={() => recentAssets.setSort("recent")}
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
