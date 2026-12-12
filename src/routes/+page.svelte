<script lang="ts">
  import AssetBrowser from "$lib/assets/AssetBrowser.svelte";
  import type { LibraryAsset } from "$lib/assets/library";
  import MapCanvas from "$lib/canvas/MapCanvas.svelte";
  import { createMap } from "$lib/map/document";
  import { Editor } from "$lib/map/editor";
  import { openMap, saveMap } from "$lib/map/file";
  import TopBar from "$lib/ui/TopBar.svelte";

  const editor = new Editor(createMap("Untitled map", 30, 20));
  let selectedAsset = $state<LibraryAsset | null>(null);

  function onKeyDown(event: KeyboardEvent) {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if ((key === "z" && event.shiftKey) || key === "y") editor.redo();
    else if (key === "z") editor.undo();
    else if (key === "s") saveMap(editor, event.shiftKey);
    else if (key === "o") openMap(editor);
    else return;
    event.preventDefault();
  }
</script>

<svelte:window onkeydown={onKeyDown} />

<main>
  <TopBar {editor} />
  <div class="body">
    <div class="workspace">
      <MapCanvas {editor} />
    </div>
    <AssetBrowser bind:selected={selectedAsset} />
  </div>
</main>

<style>
  :global(html, body) {
    margin: 0;
    height: 100%;
    overflow: hidden;
    background: #1b1d22;
    font-family: system-ui, sans-serif;
  }

  main {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
  }

  .body {
    display: flex;
    flex: 1;
    min-height: 0;
  }

  .workspace {
    position: relative;
    flex: 1;
  }
</style>
