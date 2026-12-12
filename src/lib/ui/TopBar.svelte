<script lang="ts">
  import type { Editor } from "$lib/map/editor";
  import { openMap, saveMap } from "$lib/map/file";

  let { editor }: { editor: Editor } = $props();
</script>

<header>
  <button onclick={() => openMap(editor)}>Open</button>
  <button onclick={() => saveMap(editor)}>Save</button>
  <button onclick={() => editor.undo()} disabled={!$editor.canUndo}>Undo</button>
  <button onclick={() => editor.redo()} disabled={!$editor.canRedo}>Redo</button>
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

  .title {
    margin-left: auto;
    opacity: 0.7;
  }
</style>
