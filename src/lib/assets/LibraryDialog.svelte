<script lang="ts">
  import { listen } from "@tauri-apps/api/event";
  import { onMount } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { open } from "$lib/ui/dialogs";
  import NumberField from "$lib/ui/NumberField.svelte";
  import { folderTrees } from "./folderTree";
  import {
    addLibrarySource,
    isPack,
    LIBRARY_CHANGED,
    libraryFolders,
    librarySources,
    removeLibrarySource,
    rescanLibrarySource,
    setFolderExcluded,
    setSourceExcluded,
    type Category,
    type LibraryFolder,
    type Source,
  } from "./library";
  import LibraryFolders from "./LibraryFolders.svelte";

  interface Props {
    onclose: () => void;
    // Pixels per square changed, so assets already picked from the source can follow.
    onresize: (sources: Source[]) => void;
  }

  let { onclose, onresize }: Props = $props();

  const CATEGORIES: Category[] = ["objects", "patterns", "terrain", "paths", "walls", "doors", "windows", "other"];
  const packFilters = [{ name: "DungeonDraft pack", extensions: ["dungeondraft_pack"] }];

  let sources = $state<Source[]>([]);
  let folders = $state.raw<LibraryFolder[]>([]);
  let error = $state("");
  // The source whose Remove was clicked, waiting for the second click.
  let removing = $state<string | null>(null);
  const opened = new SvelteSet<string>();
  const rescanning = new SvelteSet<string>();

  const trees = $derived(folderTrees(folders));

  const sourceName = (path: string) => path.split(/[\\/]/).at(-1) ?? path;

  async function refresh() {
    try {
      [sources, folders] = await Promise.all([librarySources(), libraryFolders(CATEGORIES)]);
    } catch (e) {
      error = String(e);
    }
  }

  onMount(() => {
    refresh();
    const unlisten = listen(LIBRARY_CHANGED, refresh);
    return () => void unlisten.then((stop) => stop());
  });

  async function update(change: Promise<Source[]>) {
    try {
      sources = await change;
      error = "";
    } catch (e) {
      error = String(e);
      // A checkbox shows the change that failed until the sources are read back.
      refresh();
    }
  }

  // DungeonDraft packs are drawn at 256 pixels per square, which is also the usual size for asset folders.
  async function addSource(path: string | null) {
    if (path) await update(addLibrarySource(path, 256));
  }

  async function rescan(path: string) {
    rescanning.add(path);
    try {
      await rescanLibrarySource(path);
      error = "";
    } catch (e) {
      error = String(e);
    } finally {
      rescanning.delete(path);
    }
  }

  async function remove(path: string) {
    removing = null;
    opened.delete(path);
    await update(removeLibrarySource(path));
  }

  function toggle(path: string) {
    if (opened.has(path)) opened.delete(path);
    else opened.add(path);
  }
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && onclose()} />

<div
  class="backdrop"
  role="dialog"
  aria-modal="true"
  aria-label="Asset library"
  tabindex="-1"
  onpointerdown={(e) => e.target === e.currentTarget && onclose()}
>
  <div class="dialog">
    <header>
      <h2>Asset library</h2>
      <p class="hint">
        Searches cover every checked source and folder. An unchecked one can still be searched by picking it in the
        browser.
      </p>
    </header>

    <div class="table">
      <div class="row head">
        <span></span>
        <span>Name</span>
        <span class="number">Assets</span>
        <span>Type</span>
        <span>Search</span>
        <span>Px per square</span>
        <span></span>
      </div>
      {#each sources as source (source.path)}
        {@const tree = trees.get(source.path)}
        <div class="row" class:excluded={source.excluded}>
          {#if tree && tree.children.length > 0}
            <button
              class="toggle"
              onclick={() => toggle(source.path)}
              aria-expanded={opened.has(source.path)}
              title={opened.has(source.path) ? "Hide folders" : "Show folders"}
            >
              {opened.has(source.path) ? "▾" : "▸"}
            </button>
          {:else}
            <span></span>
          {/if}
          <span class="name" title={source.path}>{sourceName(source.path)}</span>
          <span class="number">{tree ? tree.count.toLocaleString() : "…"}</span>
          <span>{isPack(source.path) ? "Pack" : "Folder"}</span>
          <input
            type="checkbox"
            checked={!source.excluded}
            onchange={(e) => update(setSourceExcluded(source.path, !e.currentTarget.checked))}
            title="Include in searches across the library"
          />
          <NumberField
            value={source.pixelsPerCell}
            logarithmic
            min={1}
            max={2048}
            onchange={async (pixelsPerCell) => {
              await update(addLibrarySource(source.path, pixelsPerCell));
              onresize(sources);
            }}
          />
          <span class="buttons">
            {#if removing === source.path}
              <button class="danger" onclick={() => remove(source.path)}>Remove</button>
              <button onclick={() => (removing = null)}>Keep</button>
            {:else}
              <button disabled={rescanning.has(source.path)} onclick={() => rescan(source.path)}>
                {rescanning.has(source.path) ? "Rescanning…" : "Rescan"}
              </button>
              <button onclick={() => (removing = source.path)} title="Remove from the library">Remove</button>
            {/if}
          </span>
        </div>
        {#if removing === source.path}
          <p class="confirm">
            Remove {sourceName(source.path)} from the library? Its files stay where they are.
          </p>
        {/if}
        {#if tree && opened.has(source.path)}
          <LibraryFolders
            {source}
            root={tree}
            onexclude={(folder, excluded) => update(setFolderExcluded(source.path, folder, excluded))}
          />
        {/if}
      {:else}
        <p class="empty">No sources yet. Add a folder of images or a DungeonDraft pack.</p>
      {/each}
    </div>

    <footer>
      <button onclick={async () => addSource(await open({ directory: true, title: "Add asset folder" }))}>
        Add folder…
      </button>
      <button onclick={async () => addSource(await open({ title: "Add DungeonDraft pack", filters: packFilters }))}>
        Add pack…
      </button>
      <span class="error" title={error}>{error}</span>
      <button class="primary" onclick={onclose}>Done</button>
    </footer>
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
    width: 760px;
    height: min(640px, 85vh);
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 16px 48px rgb(0 0 0 / 0.5);
    color: var(--text);
    font-size: 12px;
  }

  header,
  footer {
    display: flex;
    gap: 8px;
    padding: 10px 12px;
  }

  header {
    flex-direction: column;
    gap: 4px;
    border-bottom: 1px solid var(--divider);
  }

  footer {
    align-items: center;
    border-top: 1px solid var(--divider);
  }

  h2 {
    margin: 0;
    color: var(--text-strong);
    font-size: 13px;
  }

  .hint {
    margin: 0;
    color: var(--text-dim);
  }

  .table {
    flex: 1;
    overflow-y: auto;
  }

  .row {
    display: grid;
    grid-template-columns: 20px 1fr 70px 50px 46px 78px 150px;
    align-items: center;
    gap: 6px;
    min-height: 30px;
    padding: 0 12px 0 6px;
  }

  .row:not(.head):hover {
    background: var(--bg-raised);
  }

  .head {
    position: sticky;
    top: 0;
    z-index: 1;
    min-height: 26px;
    background: var(--bg-panel);
    border-bottom: 1px solid var(--divider);
    color: var(--text-dim);
    font-size: 11px;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .excluded .name {
    color: var(--text-dim);
  }

  .number {
    text-align: right;
  }

  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 4px;
  }

  button {
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: inherit;
    font: inherit;
    padding: 3px 8px;
  }

  button:disabled {
    opacity: 0.5;
  }

  .toggle {
    width: 20px;
    padding: 0;
    background: none;
    border: none;
  }

  .danger {
    border-color: var(--accent);
  }

  .confirm,
  .empty {
    margin: 0;
    padding: 4px 12px 8px 32px;
    color: var(--text-dim);
  }

  .empty {
    padding: 16px 12px;
  }

  footer button {
    padding: 5px 14px;
  }

  .error {
    flex: 1;
    overflow: hidden;
    color: var(--text-strong);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--text-on-accent);
  }
</style>
