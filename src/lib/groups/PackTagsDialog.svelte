<script lang="ts">
  import { onMount } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { isPack, librarySources, packTags, type PackTags } from "$lib/assets/library";
  import type { GroupLibrary } from "./groupLibrary.svelte";
  import { tagGroups } from "./tagGroups";

  interface Props {
    library: GroupLibrary;
    onclose: () => void;
  }

  let { library, onclose }: Props = $props();

  let packs = $state<string[]>([]);
  let packPath = $state("");
  let found = $state<PackTags | null>(null);
  let error = $state("");
  const checked = new SvelteSet<string>();
  const expanded = new SvelteSet<string>();

  const counts = $derived(new Map(found?.tags.map((t) => [t.name, t.paths.length]) ?? []));
  // Tags outside every set still need a place in the list.
  const sets = $derived.by(() => {
    if (!found) return [];
    const inSets = new Set(found.sets.flatMap((s) => s.tags));
    const others = found.tags.map((t) => t.name).filter((name) => !inSets.has(name));
    return others.length > 0 ? [...found.sets, { name: "Other tags", tags: others }] : found.sets;
  });
  const assetCount = $derived([...checked].reduce((sum, name) => sum + (counts.get(name) ?? 0), 0));

  onMount(async () => {
    packs = (await librarySources()).map((s) => s.path).filter(isPack);
    packPath = packs[0] ?? "";
  });

  $effect(() => {
    const path = packPath;
    found = null;
    error = "";
    checked.clear();
    expanded.clear();
    if (!path) return;
    let stale = false;
    packTags(path)
      .then((tags) => {
        if (!stale) found = tags;
      })
      .catch((e) => (error = String(e)));
    return () => {
      stale = true;
    };
  });

  const packName = (path: string) => path.split(/[\\/]/).at(-1)?.replace(/\.dungeondraft_pack$/i, "") ?? path;

  function toggleSet(tags: string[]) {
    const all = tags.every((t) => checked.has(t));
    for (const tag of tags) {
      if (all) checked.delete(tag);
      else checked.add(tag);
    }
  }

  function toggleTag(tag: string) {
    if (checked.has(tag)) checked.delete(tag);
    else checked.add(tag);
  }

  function addGroups() {
    if (!found) return;
    const tags = found.tags.filter((t) => checked.has(t.name));
    library.addAll(tagGroups(library.groups, found.sets, tags));
    onclose();
  }
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && onclose()} />

<div class="backdrop" role="presentation" onpointerdown={(e) => e.target === e.currentTarget && onclose()}>
  <div class="dialog" role="dialog" aria-modal="true" aria-label="Import asset groups from a pack">
    <h2>Import asset groups from a pack</h2>
    {#if packs.length === 0}
      <p class="hint">Add a DungeonDraft pack to the asset library first, with the box button next to the folder list.</p>
    {:else}
      <select bind:value={packPath}>
        {#each packs as path (path)}
          <option value={path}>{packName(path)}</option>
        {/each}
      </select>
      <p class="hint">Each tag you pick becomes an asset group inside a group for its set. Large groups take a while to load when picked.</p>
      <ul>
        {#if error}
          <li class="hint">{error}</li>
        {:else if !found}
          <li class="hint">Reading tags…</li>
        {:else}
          {#each sets as set (set.name)}
            {@const all = set.tags.every((t) => checked.has(t))}
            {@const some = set.tags.some((t) => checked.has(t))}
            <li class="set">
              <button
                class="toggle"
                onclick={() => (expanded.has(set.name) ? expanded.delete(set.name) : expanded.add(set.name))}
                aria-expanded={expanded.has(set.name)}
                title={expanded.has(set.name) ? "Hide tags" : "Show tags"}
              >
                {expanded.has(set.name) ? "▾" : "▸"}
              </button>
              <label>
                <input type="checkbox" checked={all} indeterminate={some && !all} onchange={() => toggleSet(set.tags)} />
                <span>{set.name}</span>
              </label>
              <span class="count">{set.tags.length} tags</span>
            </li>
            {#if expanded.has(set.name)}
              {#each set.tags as tag (tag)}
                <li class="tag">
                  <label>
                    <input type="checkbox" checked={checked.has(tag)} onchange={() => toggleTag(tag)} />
                    <span>{tag}</span>
                  </label>
                  <span class="count">{counts.get(tag)}</span>
                </li>
              {/each}
            {/if}
          {:else}
            <li class="hint">This pack has no tags.</li>
          {/each}
        {/if}
      </ul>
    {/if}
    <div class="actions">
      <span class="summary">{checked.size} tags, {assetCount} assets</span>
      <button type="button" onclick={onclose}>Cancel</button>
      <button type="button" class="primary" disabled={checked.size === 0} onclick={addGroups}>Add groups</button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: grid;
    place-items: center;
    background: rgb(0 0 0 / 0.5);
  }

  .dialog {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 420px;
    padding: 16px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 16px 48px rgb(0 0 0 / 0.5);
    color: var(--text);
    font-size: 12px;
  }

  h2 {
    margin: 0 0 4px;
    font-size: 13px;
  }

  select {
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
  }

  ul {
    height: 320px;
    margin: 0;
    padding: 4px 0;
    overflow-y: auto;
    list-style: none;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  li {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
  }

  li.tag {
    padding-left: 34px;
  }

  label {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  label span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .toggle {
    width: 20px;
    padding: 0;
    background: none;
    border: none;
    color: inherit;
  }

  .count,
  .summary,
  .hint {
    opacity: 0.6;
  }

  .hint {
    margin: 0;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 6px;
    margin-top: 4px;
  }

  .summary {
    margin-right: auto;
  }

  button {
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 5px 14px;
  }

  .primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--text-on-accent);
  }

  .primary:disabled {
    opacity: 0.5;
  }
</style>
