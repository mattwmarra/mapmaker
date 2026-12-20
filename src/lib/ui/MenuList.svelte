<script lang="ts">
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import type { MenuEntry, MenuItem } from "./menu";

  interface Props {
    entries: MenuEntry[];
    onchoose: (item: MenuItem) => void;
  }

  let { entries, onchoose }: Props = $props();
</script>

<div class="list" role="menu">
  {#each entries as entry, i (i)}
    {#if entry === "separator"}
      <div class="separator"></div>
    {:else}
      <button class="item" role="menuitem" disabled={entry.disabled} onclick={() => onchoose(entry)}>
        <span class="check">{entry.checked ? "●" : ""}</span>
        <span class="label">{entry.label}</span>
        <span class="shortcut">{entry.shortcutId ? hotkeys.label(entry.shortcutId) : ""}</span>
      </button>
    {/if}
  {/each}
</div>

<style>
  .list {
    min-width: 220px;
    padding: 4px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
    color: var(--text);
    font-size: 12px;
  }

  .item {
    display: flex;
    align-items: center;
    width: 100%;
    padding: 5px 8px;
    background: none;
    border: none;
    border-radius: 3px;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  .item:hover:not(:disabled) {
    background: var(--accent);
    color: var(--text-on-accent);
  }

  .item:disabled {
    opacity: 0.4;
  }

  .check {
    width: 16px;
    font-size: 9px;
  }

  .label {
    flex: 1;
  }

  .shortcut {
    margin-left: 24px;
    opacity: 0.6;
  }

  .separator {
    height: 1px;
    margin: 4px 6px;
    background: var(--bg-hover);
  }
</style>
