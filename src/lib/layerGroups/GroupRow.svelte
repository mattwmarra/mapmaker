<script lang="ts">
  import type { HTMLButtonAttributes } from "svelte/elements";
  import EyeToggle from "$lib/layers/EyeToggle.svelte";
  import LockToggle from "$lib/layers/LockToggle.svelte";
  import RowName from "$lib/layers/RowName.svelte";
  import type { LayerGroup } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import { updateGroup } from "./groupCommands";

  interface Props {
    editor: Editor;
    group: LayerGroup;
    open: boolean;
    renaming: boolean;
    onrename: (name: string | null) => void;
    onstartrename: () => void;
    ontoggle: () => void;
    onpick: () => void;
    drag: HTMLButtonAttributes;
  }

  let { editor, group, open, renaming, onrename, onstartrename, ontoggle, onpick, drag }: Props = $props();
</script>

<EyeToggle shown={group.visible} what="group" onclick={() => editor.run(updateGroup(group.id, { visible: !group.visible }))} />
<button class="caret" class:open title={open ? "Close group" : "Open group"} onclick={ontoggle}>
  <svg viewBox="0 0 16 16"><path d="M6 4l4 4-4 4" /></svg>
</button>
<button class="body" onclick={onpick} ondblclick={onstartrename} {...drag}>
  <svg class="folder" viewBox="0 0 16 16"><path d="M1.5 4.5v8h13v-7H7.5L6 4H1.5z" /></svg>
  <RowName name={group.name} {renaming} {onrename} />
  {#if group.blendMode !== "normal" || group.opacity < 1}
    <span class="blend" title="Its layers blend as one image">
      {group.blendMode === "normal" ? "" : group.blendMode} {group.opacity < 1 ? `${Math.round(group.opacity * 100)}%` : ""}
    </span>
  {/if}
</button>
<LockToggle locked={group.locked} what="group" onclick={() => editor.run(updateGroup(group.id, { locked: !group.locked }))} />

<style>
  button {
    background: none;
    border: none;
    color: inherit;
    font: inherit;
    padding: 0;
  }

  .caret {
    display: grid;
    place-items: center;
    align-self: stretch;
    width: 18px;
  }

  .caret svg {
    transition: transform 0.12s;
  }

  .caret.open svg {
    transform: rotate(90deg);
  }

  .body {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 9px 8px 9px 2px;
    text-align: left;
  }

  .blend {
    flex: none;
    opacity: 0.55;
    font-size: 11px;
    text-transform: capitalize;
  }

  svg {
    flex: none;
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linejoin: round;
    stroke-linecap: round;
  }

  .folder {
    color: var(--accent);
  }
</style>
