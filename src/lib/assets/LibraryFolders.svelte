<script lang="ts">
  import { SvelteSet } from "svelte/reactivity";
  import { excludedWithParent, type FolderNode } from "./folderTree";
  import type { Source } from "./library";

  interface Props {
    source: Source;
    root: FolderNode;
    onexclude: (folder: string, excluded: boolean) => void;
  }

  let { source, root, onexclude }: Props = $props();

  // Big packs hold thousands of folders, so only the opened ones render their subfolders.
  const expanded = new SvelteSet<string>();

  function toggle(folder: string) {
    if (expanded.has(folder)) expanded.delete(folder);
    else expanded.add(folder);
  }
</script>

{#snippet folders(nodes: FolderNode[], depth: number)}
  {#each nodes as node (node.folder)}
    {@const withParent = source.excluded || excludedWithParent(node.folder, source.excludedFolders)}
    {@const excluded = withParent || source.excludedFolders.includes(node.folder)}
    <li style:padding-left="{8 + depth * 16}px">
      {#if node.children.length > 0}
        <button
          class="toggle"
          onclick={() => toggle(node.folder)}
          aria-expanded={expanded.has(node.folder)}
          title={expanded.has(node.folder) ? "Hide subfolders" : "Show subfolders"}
        >
          {expanded.has(node.folder) ? "▾" : "▸"}
        </button>
      {:else}
        <span class="toggle"></span>
      {/if}
      <label class:excluded title={withParent ? "Left out with the folder or source above it" : node.folder}>
        <input
          type="checkbox"
          checked={!excluded}
          disabled={withParent}
          onchange={(e) => onexclude(node.folder, !e.currentTarget.checked)}
        />
        <span>{node.name}</span>
      </label>
      <span class="count">{node.count.toLocaleString()}</span>
    </li>
    {#if expanded.has(node.folder)}
      {@render folders(node.children, depth + 1)}
    {/if}
  {/each}
{/snippet}

<ul>
  {@render folders(root.children, 0)}
</ul>

<style>
  ul {
    max-height: 280px;
    margin: 0 12px 6px 38px;
    padding: 4px 0;
    overflow-y: auto;
    list-style: none;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }

  li {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 1px 8px;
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

  label.excluded span {
    color: var(--text-dim);
  }

  .toggle {
    flex: none;
    width: 20px;
    padding: 0;
    background: none;
    border: none;
    color: inherit;
    font: inherit;
  }

  .count {
    color: var(--text-dim);
  }
</style>
