<script lang="ts">
  import type { MenuEntry, MenuItem } from "./menu";

  interface Props {
    label: string;
    entries: MenuEntry[];
    open: boolean;
    dropdown?: boolean;
    onopen: () => void;
    onclose: () => void;
    onhover: () => void;
  }

  let { label, entries, open, dropdown = false, onopen, onclose, onhover }: Props = $props();

  function choose(item: MenuItem) {
    onclose();
    item.action();
  }
</script>

<div class="menu">
  <button
    class="trigger"
    class:open
    class:dropdown
    onclick={() => (open ? onclose() : onopen())}
    onpointerenter={onhover}
  >
    {label}
    {#if dropdown}<span class="caret">▾</span>{/if}
  </button>

  {#if open}
    <div class="popup" role="menu">
      {#each entries as entry, i (i)}
        {#if entry === "separator"}
          <div class="separator"></div>
        {:else}
          <button class="item" role="menuitem" disabled={entry.disabled} onclick={() => choose(entry)}>
            <span class="check">{entry.checked ? "●" : ""}</span>
            <span class="label">{entry.label}</span>
            <span class="shortcut">{entry.shortcut ?? ""}</span>
          </button>
        {/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  .menu {
    position: relative;
  }

  button {
    background: none;
    border: none;
    color: inherit;
    font: inherit;
  }

  .trigger {
    padding: 4px 10px;
    border-radius: 4px;
  }

  .trigger:hover,
  .trigger.open {
    background: #33363e;
  }

  .trigger.dropdown {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 120px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
  }

  .trigger.dropdown:hover,
  .trigger.dropdown.open {
    border-color: #4a4e58;
  }

  .caret {
    margin-left: auto;
    opacity: 0.6;
  }

  .popup {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    z-index: 10;
    min-width: 220px;
    padding: 4px;
    background: #24272e;
    border: 1px solid #3a3e47;
    border-radius: 6px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
  }

  .item {
    display: flex;
    align-items: center;
    width: 100%;
    padding: 5px 8px;
    border-radius: 4px;
    text-align: left;
  }

  .item:hover:not(:disabled) {
    background: #d9a441;
    color: #1b1d22;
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
    background: #3a3e47;
  }
</style>
