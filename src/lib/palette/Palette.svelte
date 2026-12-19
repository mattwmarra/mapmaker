<script lang="ts">
  import { onMount, tick } from "svelte";
  import { actions } from "$lib/actions/actions.svelte";
  import { librarySources, type FoundAsset, type Source } from "$lib/assets/library";
  import { LibraryResults } from "$lib/assets/libraryResults.svelte";
  import type { Pick } from "$lib/assets/pick";
  import { recentAssets } from "$lib/assets/recent.svelte";
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import LayerIcon from "$lib/layers/LayerIcon.svelte";
  import type { Editor } from "$lib/map/editor";
  import { actionEntries, assetEntries, layerEntries, paletteAction, rank, type Entry } from "./palette";

  interface Props {
    editor: Editor;
    // Where keys work right now, so a tool from another mode can switch to its mode first.
    scopes: string[];
    onlayer: (id: string) => void;
    onpick: (pick: Pick) => void;
  }

  let { editor, scopes, onlayer, onpick }: Props = $props();

  // How many runs the palette remembers to list first.
  const REMEMBERED = 20;
  // Enough to find the right one among a few close names, without burying the actions.
  const ASSETS_SHOWN = 20;

  let open = $state(false);
  let query = $state("");
  let chosen = $state(0);
  // Newest first, for as long as the app is open.
  let recent = $state.raw<string[]>([]);
  let sources = $state.raw<Source[]>([]);
  const found = new LibraryResults();
  let input = $state<HTMLInputElement>();
  let list = $state<HTMLUListElement>();

  const entries = $derived(
    open ? [...actionEntries(actions.all, scopes, (id) => hotkeys.label(id)), ...layerEntries($editor.map.layers, onlayer)] : [],
  );
  // Assets only come up for a search, since a library lists thousands. They follow the library's own ranking, which
  // matches tags and folders as well as names, so they are added after the fuzzy ranking rather than put through it.
  const assets = $derived(
    open && query.trim()
      ? Array.from({ length: Math.min(found.total, ASSETS_SHOWN) }, (_, i) => found.at(i)).filter((a) => a !== undefined)
      : [],
  );
  const shown = $derived([...rank(entries, query, recent), ...assetEntries(assets, place)]);

  $effect(() => {
    if (!open || !query.trim()) return;
    found.search({
      categories: ["objects"],
      query: query.trim(),
      source: null,
      folder: null,
      sort: "relevance",
      recent: [],
      collapse: true,
    });
  });

  onMount(() => actions.register([paletteAction(show)]));

  async function show() {
    open = true;
    query = "";
    chosen = 0;
    await tick();
    input?.focus();
    sources = await librarySources();
  }

  function place(asset: FoundAsset) {
    const source = sources.find((s) => s.path === asset.source);
    if (!source) return;
    recentAssets.use("objects", [asset.path]);
    onpick({ groupId: null, assets: [{ path: asset.path, pixelsPerCell: source.pixelsPerCell, weight: 1 }] });
  }

  function run(entry: Entry) {
    open = false;
    recent = [entry.id, ...recent.filter((id) => id !== entry.id)].slice(0, REMEMBERED);
    entry.run();
  }

  async function choose(index: number) {
    chosen = (index + shown.length) % shown.length;
    await tick();
    list?.children[chosen]?.scrollIntoView({ block: "nearest" });
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "ArrowDown") choose(chosen + 1);
    else if (event.key === "ArrowUp") choose(chosen - 1);
    else if (event.key === "Enter" && shown[chosen]) run(shown[chosen]);
    else if (event.key === "Escape") open = false;
    else return;
    event.preventDefault();
  }
</script>

{#if open}
  <div
    class="backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="Command palette"
    tabindex="-1"
    onpointerdown={(e) => e.target === e.currentTarget && (open = false)}
  >
    <div class="palette">
      <input
        bind:this={input}
        bind:value={query}
        type="text"
        placeholder="Search actions, layers and assets"
        oninput={() => (chosen = 0)}
        {onkeydown}
      />
      <ul bind:this={list}>
        {#each shown as entry, i (entry.id)}
          <li>
            <button class:chosen={i === chosen} onpointermove={() => (chosen = i)} onclick={() => run(entry)}>
              <span class="icon">
                {#if entry.layer}<LayerIcon kind={entry.layer} />{/if}
              </span>
              <span class="label">{entry.label}</span>
              <span class="detail">{entry.detail}</span>
              {#if entry.key}<kbd>{entry.key}</kbd>{/if}
            </button>
          </li>
        {:else}
          <li class="empty">Nothing matches</li>
        {/each}
      </ul>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding-top: 12vh;
    background: rgb(0 0 0 / 0.35);
  }

  .palette {
    display: flex;
    flex-direction: column;
    width: 520px;
    max-height: 60vh;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 16px 48px rgb(0 0 0 / 0.5);
    color: var(--text);
    font-size: 12px;
    overflow: hidden;
  }

  input {
    margin: 8px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    font-size: 12px;
    padding: 6px 8px;
    outline: none;
  }

  input:focus {
    border-color: var(--accent);
  }

  ul {
    margin: 0;
    padding: 0 4px 4px;
    list-style: none;
    overflow-y: auto;
  }

  button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 5px 8px;
    background: none;
    border: none;
    border-radius: 3px;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  button.chosen {
    background: var(--bg-hover);
  }

  .icon {
    display: grid;
    width: 14px;
    flex: none;
    opacity: 0.55;
  }

  .label {
    white-space: nowrap;
  }

  .detail {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    opacity: 0.5;
  }

  kbd {
    padding: 0 4px;
    border: 1px solid var(--border-strong);
    border-radius: 3px;
    font: inherit;
    font-size: 11px;
  }

  .empty {
    padding: 6px 8px;
    opacity: 0.6;
  }
</style>
