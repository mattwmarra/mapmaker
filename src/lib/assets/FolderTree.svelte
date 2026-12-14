<script lang="ts">
  import { SvelteSet } from "svelte/reactivity";
  import ContextMenu from "$lib/ui/ContextMenu.svelte";
  import type { MenuEntry } from "$lib/ui/menu";
  import { visibleFolders } from "./filter";

  interface Props {
    folders: string[];
    counts: Map<string, number>;
    total: number;
    rootName: string;
    folder: string;
    // What right-clicking a folder offers, if anything; "" is the root.
    menu: ((folder: string) => MenuEntry[]) | null;
  }

  let { folders, counts, total, rootName, folder = $bindable(), menu }: Props = $props();

  const expanded = new SvelteSet<string>();
  let folderMenu = $state<{ x: number; y: number; entries: MenuEntry[] } | null>(null);
  const parents = $derived(new Set(folders.map((f) => f.slice(0, Math.max(0, f.lastIndexOf("/")))).filter(Boolean)));
  const rows = $derived(visibleFolders(folders, expanded));

  function toggle(f: string) {
    if (expanded.has(f)) expanded.delete(f);
    else expanded.add(f);
  }

  function openMenu(event: MouseEvent, f: string) {
    if (menu) folderMenu = { x: event.clientX, y: event.clientY, entries: menu(f) };
  }
</script>

<ul class="tree">
  <li>
    <button class="row" class:selected={folder === ""} onclick={() => (folder = "")} oncontextmenu={(e) => openMenu(e, "")}>
      <span class="name">{rootName}</span>
      <span class="count">{total}</span>
    </button>
  </li>
  {#each rows as f (f)}
    {@const depth = f.split("/").length}
    <li style:padding-left="{depth * 12}px">
      {#if parents.has(f)}
        <button class="caret" class:open={expanded.has(f)} onclick={() => toggle(f)} aria-label="Show subfolders">
          <svg viewBox="0 0 16 16"><path d="M6 4l4 4-4 4" /></svg>
        </button>
      {:else}
        <span class="caret"></span>
      {/if}
      <button
        class="row"
        class:selected={folder === f}
        class:empty={!counts.has(f)}
        onclick={() => (folder = f)}
        ondblclick={() => parents.has(f) && toggle(f)}
        oncontextmenu={(e) => openMenu(e, f)}
        title={f}
      >
        <span class="name">{f.split("/").at(-1)}</span>
        <span class="count">{counts.get(f) ?? 0}</span>
      </button>
    </li>
  {/each}
</ul>

{#if folderMenu}
  <ContextMenu {...folderMenu} onclose={() => (folderMenu = null)} />
{/if}

<style>
  .tree {
    flex: none;
    height: 120px;
    min-height: 60px;
    margin: 0;
    padding: 2px 0;
    overflow-y: auto;
    resize: vertical;
    list-style: none;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
  }

  li {
    display: flex;
    align-items: center;
  }

  button {
    background: none;
    border: none;
    color: inherit;
    font: inherit;
  }

  .row {
    display: flex;
    flex: 1;
    gap: 6px;
    min-width: 0;
    padding: 2px 6px;
    border-radius: 3px;
    text-align: left;
  }

  .row:hover {
    background: #2b2e36;
  }

  .row.empty {
    opacity: 0.45;
  }

  .row.selected {
    background: #3a3e47;
    color: #fff;
  }

  .caret {
    display: grid;
    flex: none;
    place-items: center;
    width: 16px;
    height: 16px;
    padding: 0;
    opacity: 0.6;
  }

  .caret svg {
    width: 10px;
    height: 10px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    transition: transform 0.1s;
  }

  .caret.open svg {
    transform: rotate(90deg);
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count {
    opacity: 0.5;
    font-size: 12px;
  }
</style>
