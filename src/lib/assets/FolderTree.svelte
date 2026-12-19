<script lang="ts">
  import { listen } from "@tauri-apps/api/event";
  import { SvelteSet } from "svelte/reactivity";
  import { editTraits } from "$lib/traits/editingTraits.svelte";
  import ContextMenu from "$lib/ui/ContextMenu.svelte";
  import type { MenuEntry } from "$lib/ui/menu";
  import { folderKey, folderRows, type FolderRow, type Scope } from "./folders";
  import {
    isPack,
    LIBRARY_CHANGED,
    libraryFolders,
    rescanLibrarySource,
    searchLibrary,
    setFolderExcluded,
    setFolderKind,
    setSourceExcluded,
    type AssetKind,
    type LibraryFolder,
    type Source,
  } from "./library";
  import { libraryQuery } from "./libraryResults.svelte";
  import type { AssetTab } from "./tabs";

  interface Props {
    tab: AssetTab;
    sources: Source[];
    scope: Scope | null;
    onscope: (scope: Scope) => void;
    // A source or folder was excluded or included, which changes what a search finds.
    onexclude: () => void;
    onmanage: () => void;
    onerror: (error: string) => void;
  }

  let { tab, sources = $bindable(), scope, onscope, onexclude, onmanage, onerror }: Props = $props();

  let folders = $state.raw<LibraryFolder[]>([]);
  const expanded = new SvelteSet<string>();
  let folderMenu = $state<{ x: number; y: number; entries: MenuEntry[] } | null>(null);
  const rows = $derived(folderRows(folders, expanded));

  $effect(() => {
    loadFolders(tab);
    const listening = listen(LIBRARY_CHANGED, () => loadFolders(tab));
    return () => {
      listening.then((stop) => stop());
    };
  });

  async function loadFolders(shown: AssetTab) {
    const found = await libraryFolders(shown.categories);
    if (tab === shown) folders = found;
  }

  function toggle(row: FolderRow) {
    const key = folderKey(row.source, row.folder);
    if (expanded.has(key)) expanded.delete(key);
    else expanded.add(key);
  }

  const chosen = (row: FolderRow) => scope?.source === row.source && (scope.folder ?? "") === row.folder;

  const folderKinds: { kind: AssetKind | null; label: string }[] = [
    { kind: null, label: "Auto" },
    { kind: "objects", label: "Objects" },
    { kind: "patterns", label: "Patterns" },
    { kind: "paths", label: "Paths" },
    { kind: "walls", label: "Walls" },
    { kind: "doors", label: "Doors" },
    { kind: "windows", label: "Windows" },
  ];

  function menu(row: FolderRow): MenuEntry[] {
    const exclusion = {
      label: row.excluded ? "Include in Search" : "Exclude from Search",
      action: () => setExcluded(row, !row.excluded),
    };
    const entries: MenuEntry[] = [exclusion, { label: "Set Traits…", action: () => setTraits(row) }];
    if (!row.folder) entries.push({ label: "Manage Library…", action: onmanage });
    // A pack sorts its own images by kind.
    if (isPack(row.source)) return entries;
    const current = sources.find((s) => s.path === row.source)?.folderKinds[row.folder] ?? null;
    const choices = folderKinds.map(({ kind, label }) => ({
      label,
      checked: current === kind,
      action: () => treatFolderAs(row, kind),
    }));
    return [...entries, "separator", { label: "Treat Folder As", disabled: true, action: () => {} }, ...choices];
  }

  function openMenu(event: MouseEvent, row: FolderRow) {
    folderMenu = { x: event.clientX, y: event.clientY, entries: menu(row) };
  }

  async function setExcluded(row: FolderRow, excluded: boolean) {
    try {
      sources = row.folder
        ? await setFolderExcluded(row.source, row.folder, excluded)
        : await setSourceExcluded(row.source, excluded);
      loadFolders(tab);
      onexclude();
    } catch (e) {
      onerror(String(e));
    }
  }

  async function setTraits(row: FolderRow) {
    try {
      const inFolder = libraryQuery(tab, "", { source: row.source, folder: row.folder || null }, false);
      const found = await searchLibrary(inFolder, 0, row.count);
      editTraits(row.name, found.assets.map((a) => a.path));
    } catch (e) {
      onerror(String(e));
    }
  }

  // Images are sorted by kind while indexing, so the source is indexed again to take the new kind in.
  async function treatFolderAs(row: FolderRow, folderKind: AssetKind | null) {
    try {
      sources = await setFolderKind(row.source, row.folder, folderKind);
      await rescanLibrarySource(row.source);
    } catch (e) {
      onerror(String(e));
    }
  }
</script>

<ul class="tree">
  {#each rows as row (folderKey(row.source, row.folder))}
    <li style:padding-left="{row.depth * 12}px">
      {#if row.parent}
        <button
          class="caret"
          class:open={expanded.has(folderKey(row.source, row.folder))}
          onclick={() => toggle(row)}
          aria-label="Show subfolders"
        >
          <svg viewBox="0 0 16 16"><path d="M6 4l4 4-4 4" /></svg>
        </button>
      {:else}
        <span class="caret"></span>
      {/if}
      <button
        class="row"
        class:source={row.depth === 0}
        class:selected={chosen(row)}
        class:dimmed={row.dimmed}
        onclick={() => onscope({ source: row.source, folder: row.folder || null })}
        ondblclick={() => row.parent && toggle(row)}
        oncontextmenu={(e) => openMenu(e, row)}
        title={row.dimmed ? `${row.folder || row.source}\nLeft out of searches across the library` : row.folder || row.source}
      >
        <span class="name">{row.name}</span>
        <span class="count">{row.count.toLocaleString()}</span>
      </button>
    </li>
  {:else}
    <li class="none">No sources in the library</li>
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
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  li {
    display: flex;
    align-items: center;
  }

  .none {
    padding: 2px 6px;
    opacity: 0.55;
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
    background: var(--bg-raised);
  }

  .row.source {
    color: var(--text-strong);
  }

  .row.dimmed {
    opacity: 0.45;
  }

  .row.selected {
    background: var(--bg-hover);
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
