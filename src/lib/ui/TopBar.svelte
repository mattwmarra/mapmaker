<script lang="ts">
  import type { Editor } from "$lib/map/editor";
  import { openMap, saveMap } from "$lib/map/file";

  interface Props {
    editor: Editor;
    editing: boolean;
    onmode: (editing: boolean) => void;
  }

  let { editor, editing, onmode }: Props = $props();
</script>

<header>
  <button onclick={() => openMap(editor)}>Open</button>
  <button onclick={() => saveMap(editor)}>Save</button>
  <button onclick={() => editor.undo()} disabled={!$editor.canUndo}>Undo</button>
  <button onclick={() => editor.redo()} disabled={!$editor.canRedo}>Redo</button>
  <div class="modes">
    <button class:active={!editing} onclick={() => onmode(false)} title="Place assets">Place</button>
    <button class:active={editing} onclick={() => onmode(true)} title="Edit the active layer (Tab, or hold Ctrl)">Edit</button>
  </div>
  <span class="title">{$editor.map.name}{$editor.isDirty ? " *" : ""}</span>
</header>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 36px;
    padding: 0 8px;
    background: #24272e;
    border-bottom: 1px solid #33363e;
    color: #d6d8dc;
    font-size: 13px;
  }

  button {
    background: none;
    border: 1px solid transparent;
    border-radius: 4px;
    color: inherit;
    font: inherit;
    padding: 4px 10px;
  }

  button:hover:not(:disabled) {
    background: #33363e;
  }

  button:disabled {
    opacity: 0.4;
  }

  .modes {
    display: flex;
    margin-left: 16px;
    border: 1px solid #3a3e47;
    border-radius: 5px;
  }

  .modes button {
    border-radius: 4px;
  }

  .modes button.active {
    background: #d9a441;
    color: #1b1d22;
  }

  .title {
    margin-left: auto;
    opacity: 0.7;
  }
</style>
