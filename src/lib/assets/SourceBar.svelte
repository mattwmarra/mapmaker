<script lang="ts">
  import { open } from "$lib/ui/dialogs";
  import { onMount } from "svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import { addLibrarySource, librarySources, removeLibrarySource, type Source } from "./library";

  interface Props {
    sources: Source[];
    sourcePath: string;
    onpixelspercell: (pixelsPerCell: number) => void;
    onerror: (error: string) => void;
  }

  let { sources = $bindable(), sourcePath = $bindable(), onpixelspercell, onerror }: Props = $props();

  let showFolderSettings = $state(false);

  const source = $derived(sources.find((s) => s.path === sourcePath));
  const sourceName = (path: string) => path.split(/[\\/]/).at(-1) ?? path;

  const packFilters = [{ name: "DungeonDraft pack", extensions: ["dungeondraft_pack"] }];

  onMount(async () => {
    sources = await librarySources();
    sourcePath = sources[0]?.path ?? "";
  });

  // DungeonDraft packs are drawn at 256 pixels per square, which is also the usual size for asset folders.
  async function addSource(path: string | null) {
    if (!path) return;
    try {
      const before = new Set(sources.map((s) => s.path));
      sources = await addLibrarySource(path, 256);
      sourcePath = sources.find((s) => !before.has(s.path))?.path ?? sourcePath;
    } catch (e) {
      onerror(String(e));
    }
  }

  async function removeFolder() {
    sources = await removeLibrarySource(sourcePath);
    sourcePath = sources[0]?.path ?? "";
  }
</script>

<div class="row">
  <select bind:value={sourcePath} disabled={sources.length === 0}>
    {#each sources as s (s.path)}
      <option value={s.path}>{sourceName(s.path)}</option>
    {:else}
      <option value="">No asset folders</option>
    {/each}
  </select>
  <button onclick={async () => addSource(await open({ directory: true, title: "Add asset folder" }))} title="Add asset folder">
    +
  </button>
  <button
    class="pack"
    onclick={async () => addSource(await open({ title: "Add DungeonDraft pack", filters: packFilters }))}
    title="Add DungeonDraft pack"
  >
    <svg viewBox="0 0 16 16">
      <path d="M2.5 5 8 2.5 13.5 5v6L8 13.5 2.5 11Z" />
      <path d="M2.5 5 8 7.5 13.5 5M8 7.5v6" />
    </svg>
  </button>
  {#if source}
    <button
      class="gear"
      class:open={showFolderSettings}
      onclick={() => (showFolderSettings = !showFolderSettings)}
      title="Folder settings"
      aria-expanded={showFolderSettings}
    >
      <svg viewBox="0 0 16 16">
        <circle cx="8" cy="8" r="2.2" />
        <path
          d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"
        />
      </svg>
    </button>
    <button onclick={removeFolder} title="Remove folder from library">−</button>
  {/if}
</div>

{#if source && showFolderSettings}
  <div class="folder-settings">
    <div class="row">
      <span class="label">Drawn at</span>
      <NumberField value={source.pixelsPerCell} logarithmic min={1} max={2048} onchange={onpixelspercell} />
      <span class="unit">px per square</span>
    </div>
    <p class="hint">How many pixels of this folder's images cover one map square. Set it once per asset pack.</p>
  </div>
{/if}

<style>
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  select,
  button {
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
  }

  select {
    flex: 1;
    min-width: 0;
  }

  .label {
    flex: 1;
  }

  .unit {
    opacity: 0.6;
  }

  .gear,
  .pack {
    display: grid;
    place-items: center;
    width: 30px;
    height: 28px;
    padding: 0;
  }

  .gear.open {
    border-color: var(--accent);
  }

  .gear svg,
  .pack svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.3;
    stroke-linecap: round;
  }

  .folder-settings {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 6px;
    background: var(--bg-raised);
    border: 1px solid var(--divider);
    border-radius: 3px;
  }

  .hint {
    margin: 0;
    font-size: 12px;
    opacity: 0.55;
  }
</style>
