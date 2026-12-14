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
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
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
    background: #d9a441;
    color: #1b1d22;
  }
</style>
