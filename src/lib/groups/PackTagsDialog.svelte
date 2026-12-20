<script lang="ts">
  import { onMount } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { isPack, librarySources, packTags, type PackTags } from "$lib/assets/library";
  import type { GroupLibrary } from "./groupLibrary.svelte";
  import type { AssetGroup } from "./groups";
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
  // Worked out before asking, so the count confirmed is exactly what gets added.
  let wholePack = $state.raw<AssetGroup[] | null>(null);

  const counts = $derived(new Map(found?.tags.map((t) => [t.name, t.paths.length]) ?? []));
  // Tags outside every set still need a place in the list.
  const sets = $derived.by(() => {
    if (!found) return [];
    const inSets = new Set(found.sets.flatMap((s) => s.tags));
    const others = found.tags.map((t) => t.name).filter((name) => !inSets.has(name));
    return others.length > 0 ? [...found.sets, { name: "Other tags", tags: others }] : found.sets;
  });
  const assetCount = $derived([...checked].reduce((sum, name) => sum + (counts.get(name) ?? 0), 0));
  // An asset can carry several tags, so it is counted once.
  const packAssetCount = $derived(new Set(found?.tags.flatMap((t) => t.paths)).size);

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
    wholePack = null;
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

  function addWholePack() {
    if (!wholePack) return;
    library.addAll(wholePack);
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
      {#if wholePack && found}
        <div class="confirm">
          {#if wholePack.length === 0}
            <p>Every tag in {packName(packPath)} already has an asset group.</p>
          {:else}
            <p>
              Importing all of {packName(packPath)} makes <strong>{wholePack.length.toLocaleString()} asset groups</strong> from its
              {found.tags.length.toLocaleString()} tags, holding {packAssetCount.toLocaleString()} assets.
            </p>
          {/if}
          <p class="hint">Groups you already have by the same name are kept as they are.</p>
        </div>
      {:else}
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
    {/if}
    <div class="actions">
      {#if wholePack}
        <button type="button" class="back" onclick={() => (wholePack = null)}>Back</button>
        <button type="button" onclick={onclose}>Cancel</button>
        <button type="button" class="primary" disabled={wholePack.length === 0} onclick={addWholePack}>
          Add {wholePack.length} groups
        </button>
      {:else}
        <span class="summary">{checked.size} tags, {assetCount} assets</span>
        <button
          type="button"
          disabled={!found || found.tags.length === 0}
          onclick={() => found && (wholePack = tagGroups(library.groups, found.sets, found.tags))}
          title="Make a group for every tag in the pack"
        >
          Whole pack…
        </button>
        <button type="button" onclick={onclose}>Cancel</button>
        <button type="button" class="primary" disabled={checked.size === 0} onclick={addGroups}>Add groups</button>
      {/if}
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

  .summary,
  .back {
    margin-right: auto;
  }

  .confirm {
    display: flex;
    flex-direction: column;
    gap: 8px;
    height: 320px;
    padding: 12px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  .confirm p {
    margin: 0;
    line-height: 1.5;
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
