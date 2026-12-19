<script lang="ts">
  import { excludedPlaces, scopeLabel, type Scope } from "./folders";
  import { searchLibrary, type LibraryQuery, type Source } from "./library";

  interface Props {
    sources: Source[];
    query: LibraryQuery;
    scope: Scope | null;
    // How many matches the excluded sources and folders hold between them.
    count: number;
    onscope: (scope: Scope) => void;
  }

  let { sources, query, scope, count, onscope }: Props = $props();

  // Excluding is a lasting choice, so rather than undo it the excluded places with matches are offered to search one at
  // a time, which searches them even though they are excluded.
  let places = $state.raw<{ scope: Scope; count: number }[]>([]);

  $effect(() => {
    let stale = false;
    const counted = excludedPlaces(sources, scope).map(async (place) => {
      const found = await searchLibrary({ ...query, source: place.source, folder: place.folder }, 0, 0);
      return { scope: place, count: found.total };
    });
    Promise.all(counted).then((all) => {
      if (!stale) places = all.filter((p) => p.count > 0);
    });
    return () => {
      stale = true;
    };
  });
</script>

<p class="hint">
  No matches. {count.toLocaleString()} in excluded sources{places.length > 0 ? " - show them:" : "."}
  {#each places as place (scopeLabel(place.scope))}
    <button onclick={() => onscope(place.scope)}>{scopeLabel(place.scope)} ({place.count.toLocaleString()})</button>
  {/each}
</p>

<style>
  .hint {
    margin: 0;
    font-size: 12px;
    color: var(--text-dim);
  }

  button {
    padding: 0;
    margin-right: 6px;
    background: none;
    border: none;
    color: var(--accent);
    font: inherit;
    text-align: left;
    white-space: normal;
  }

  button:hover {
    text-decoration: underline;
  }
</style>
