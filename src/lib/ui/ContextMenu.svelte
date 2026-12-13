<script lang="ts">
  import type { MenuEntry, MenuItem } from "./menu";
  import MenuList from "./MenuList.svelte";

  interface Props {
    x: number;
    y: number;
    entries: MenuEntry[];
    onclose: () => void;
  }

  let { x, y, entries, onclose }: Props = $props();

  let menu: HTMLDivElement;
  let width = $state(0);
  let height = $state(0);
  // Near the right or bottom edge the menu opens on the cursor's other side, so it stays on screen.
  const left = $derived(x + width > window.innerWidth ? Math.max(0, x - width) : x);
  const top = $derived(y + height > window.innerHeight ? Math.max(0, y - height) : y);

  function choose(item: MenuItem) {
    onclose();
    item.action();
  }

  function onPointerDown(event: PointerEvent) {
    if (!menu.contains(event.target as Node)) onclose();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    onclose();
  }

  // Caught on the way down, so Esc closes the menu without the page also clearing the selection.
  $effect(() => {
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  });
</script>

<svelte:window onwheel={onclose} onblur={onclose} />

<div class="context" bind:this={menu} bind:clientWidth={width} bind:clientHeight={height} style:left="{left}px" style:top="{top}px">
  <MenuList {entries} onchoose={choose} />
</div>

<style>
  .context {
    position: fixed;
    z-index: 20;
  }
</style>
