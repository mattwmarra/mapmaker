<script lang="ts">
  import type { Editor } from "$lib/map/editor";
  import Menu from "./Menu.svelte";
  import type { MenuEntry } from "./menu";
  import { modes, type Mode } from "./modes";

  interface Props {
    editor: Editor;
    mode: Mode;
    onmode: (mode: Mode) => void;
    fileMenu: MenuEntry[];
    editMenu: MenuEntry[];
  }

  let { editor, mode, onmode, fileMenu, editMenu }: Props = $props();

  let openMenu = $state<string | null>(null);
  let bar: HTMLElement;

  const modeMenu = $derived<MenuEntry[]>(
    modes.map((m) => ({ label: m.label, shortcut: m.shortcut, checked: m.id === mode, action: () => onmode(m.id) })),
  );
  const menus = $derived([
    { id: "mode", label: modes.find((m) => m.id === mode)?.label ?? "", entries: modeMenu, dropdown: true },
    { id: "file", label: "File", entries: fileMenu, dropdown: false },
    { id: "edit", label: "Edit", entries: editMenu, dropdown: false },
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
      dropdown={menu.dropdown}
      open={openMenu === menu.id}
      onopen={() => (openMenu = menu.id)}
      onclose={() => (openMenu = null)}
      onhover={() => {
        if (openMenu) openMenu = menu.id;
      }}
    />
    {#if menu.dropdown}<div class="divider"></div>{/if}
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
    background: #24272e;
    border-bottom: 1px solid #33363e;
    color: #d6d8dc;
    font-size: 13px;
  }

  .divider {
    width: 1px;
    height: 18px;
    margin: 0 8px;
    background: #3a3e47;
  }

  .title {
    margin-left: auto;
    opacity: 0.7;
  }
</style>
