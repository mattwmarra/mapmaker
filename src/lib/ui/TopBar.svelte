<script lang="ts">
  import type { Editor } from "$lib/map/editor";
  import Menu from "./Menu.svelte";
  import type { MenuEntry } from "./menu";

  interface Props {
    editor: Editor;
    fileMenu: MenuEntry[];
    editMenu: MenuEntry[];
  }

  let { editor, fileMenu, editMenu }: Props = $props();

  let openMenu = $state<string | null>(null);
  let bar: HTMLElement;

  const menus = $derived([
    { id: "file", label: "File", entries: fileMenu },
    { id: "edit", label: "Edit", entries: editMenu },
  ]);

  function onWindowPointerDown(event: PointerEvent) {
    if (openMenu && !bar.contains(event.target as Node)) openMenu = null;
  }

  function onWindowKeyDown(event: KeyboardEvent) {
    if (openMenu && event.key === "Escape") openMenu = null;
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} onkeydown={onWindowKeyDown} />

<header bind:this={bar}>
  {#each menus as menu (menu.id)}
    <Menu
      label={menu.label}
      entries={menu.entries}
      open={openMenu === menu.id}
      onopen={() => (openMenu = menu.id)}
      onclose={() => (openMenu = null)}
      onhover={() => {
        if (openMenu) openMenu = menu.id;
      }}
    />
  {/each}
  <span class="title">{$editor.map.name}{$editor.isDirty ? " *" : ""}</span>
</header>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 2px;
    height: 36px;
    padding: 0 8px;
    background: var(--bg-panel);
    border-bottom: 1px solid var(--divider);
    color: var(--text);
    font-size: 12px;
  }

  .title {
    margin-left: auto;
    opacity: 0.7;
  }
</style>
