<script lang="ts">
  import type { Editor } from "$lib/map/editor";
  import MenuList from "$lib/ui/MenuList.svelte";
  import type { MenuEntry } from "$lib/ui/menu";
  import { addVariant, removeVariant, renameVariant, showVariant } from "./variants";

  interface Props {
    editor: Editor;
  }

  let { editor }: Props = $props();

  let open = $state(false);
  let renaming = $state(false);
  let root: HTMLElement;

  const variants = $derived($editor.map.variants);
  const shown = $derived(variants.find((v) => v.id === $editor.map.shownVariant)!);

  // A new variant is named on the spot, like a new layer.
  function add() {
    editor.run(addVariant(`Variant ${variants.length}`));
    open = false;
    renaming = true;
  }

  function finishRename(name: string) {
    renaming = false;
    const trimmed = name.trim();
    if (trimmed && trimmed !== shown.name) editor.run(renameVariant(shown.id, trimmed));
  }

  const entries = $derived<MenuEntry[]>([
    ...variants.map((v) => ({
      label: v.name,
      checked: v.id === shown.id,
      action: () => v.id !== shown.id && editor.run(showVariant(v.id)),
    })),
    "separator",
    { label: "New variant", action: add },
    { label: "Rename variant", action: () => (renaming = true) },
    // The base map is never removed.
    { label: "Delete variant", disabled: shown.id === variants[0].id, action: () => editor.run(removeVariant(shown.id)) },
  ]);

  function onWindowPointerDown(event: PointerEvent) {
    if (open && !root.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} onkeydown={(e) => e.key === "Escape" && (open = false)} />

<div
  class="variant-menu"
  bind:this={root}
  title="A variant keeps which layers show, which lights are on, the lighting's color and darkness, and which doors stand open. Walls, rooms and stamps are shared by every variant."
>
  {#if renaming}
    <!-- svelte-ignore a11y_autofocus -->
    <input
      value={shown.name}
      autofocus
      onfocus={(e) => e.currentTarget.select()}
      onblur={(e) => finishRename(e.currentTarget.value)}
      onkeydown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") renaming = false;
      }}
    />
  {:else if variants.length === 1}
    <button class="trigger" onclick={add}>Add variant</button>
  {:else}
    <button class="trigger" class:open onclick={() => (open = !open)} aria-expanded={open}>
      Variant: <span class="name">{shown.name}</span> <span class="caret">▾</span>
    </button>
    {#if open}
      <div class="popup">
        <MenuList
          {entries}
          onchoose={(item) => {
            open = false;
            item.action();
          }}
        />
      </div>
    {/if}
  {/if}
</div>

<style>
  .variant-menu {
    position: relative;
    min-width: 0;
  }

  .trigger {
    display: flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    height: 20px;
    padding: 0 6px;
    background: none;
    border: 1px solid transparent;
    border-radius: var(--radius);
    color: var(--text-dim);
    font: inherit;
    font-weight: normal;
  }

  .trigger:hover,
  .trigger.open {
    background: var(--bg-hover);
    color: var(--text);
  }

  .name {
    overflow: hidden;
    color: var(--text);
    text-overflow: ellipsis;
  }

  .caret {
    opacity: 0.6;
  }

  input {
    width: 140px;
    height: 20px;
    padding: 0 4px;
    background: var(--bg-well);
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    box-sizing: border-box;
    color: var(--text);
    font: inherit;
    font-weight: normal;
  }

  /* Opens leftward, since the menu sits at the window's right edge. */
  .popup {
    position: absolute;
    top: calc(100% + 4px);
    right: 0;
    z-index: 10;
  }
</style>
