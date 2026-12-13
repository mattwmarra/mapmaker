<script lang="ts">
  import type { MenuEntry, MenuItem } from "./menu";
  import MenuList from "./MenuList.svelte";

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
    <div class="popup">
      <MenuList {entries} onchoose={choose} />
    </div>
  {/if}
</div>

<style>
  .menu {
    position: relative;
  }

  .trigger {
    background: none;
    border: none;
    color: inherit;
    font: inherit;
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
  }
</style>
