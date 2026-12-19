<script lang="ts">
  import ExcludedMatches from "./ExcludedMatches.svelte";
  import type { Scope } from "./folders";
  import type { LibraryQuery, Source } from "./library";
  import type { LibraryResults } from "./libraryResults.svelte";
  import type { AssetTab } from "./tabs";

  interface Props {
    results: LibraryResults;
    query: LibraryQuery;
    tab: AssetTab;
    sources: Source[];
    scope: Scope | null;
    collapse: boolean;
    onscope: (scope: Scope) => void;
    onmanage: () => void;
  }

  let { results, query, tab, sources, scope, collapse = $bindable(), onscope, onmanage }: Props = $props();
</script>

<div class="summary">
  <span class="count">
    {#if results.indexing}
      Indexing… {results.total.toLocaleString()} so far
    {:else if results.query}
      {results.total.toLocaleString()} assets
    {/if}
  </span>
  <label title="Show one of each family of variants, such as the A1 to A31 of a vine">
    <input type="checkbox" bind:checked={collapse} />
    Group variants
  </label>
</div>
{#if results.answered && results.total === 0}
  {#if sources.length === 0}
    <p class="hint">
      The library is empty. <button class="link" onclick={onmanage}>Add a folder or pack</button> to browse its art.
    </p>
  {:else if results.excludedMatches > 0}
    <ExcludedMatches {sources} {query} {scope} count={results.excludedMatches} {onscope} />
  {:else if query.query}
    <p class="hint">No {tab.label.toLowerCase()} match.</p>
  {:else}
    <p class="hint">No {tab.label.toLowerCase()} here. Right-click a folder above to choose what it holds.</p>
  {/if}
{/if}

<style>
  .summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  label {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  input {
    margin: 0;
  }

  .count {
    opacity: 0.6;
    font-size: 12px;
  }

  .link {
    padding: 0;
    background: none;
    border: none;
    color: var(--accent);
    font: inherit;
  }

  .hint {
    margin: 0;
    font-size: 12px;
    opacity: 0.55;
  }
</style>
