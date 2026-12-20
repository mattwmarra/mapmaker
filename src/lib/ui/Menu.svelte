<script lang="ts">
  import type { MenuEntry, MenuItem } from "./menu";
  import MenuList from "./MenuList.svelte";

  interface Props {
    label: string;
    entries: MenuEntry[];
    open: boolean;
    onopen: () => void;
    onclose: () => void;
    onhover: () => void;
  }

  let { label, entries, open, onopen, onclose, onhover }: Props = $props();

  function choose(item: MenuItem) {
    onclose();
    item.action();
  }
</script>

<div class="menu">
  <button
    class="trigger"
    class:open
    onclick={() => (open ? onclose() : onopen())}
    onpointerenter={onhover}
  >
    {label}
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
    border-radius: 3px;
  }

  .trigger:hover,
  .trigger.open {
    background: var(--bg-hover);
  }

  .popup {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    z-index: 10;
  }
</style>
