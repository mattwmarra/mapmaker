<script lang="ts">
  import AssetBrowser from "$lib/assets/AssetBrowser.svelte";
  import type { PickedAsset } from "$lib/assets/library";
  import MapCanvas from "$lib/canvas/MapCanvas.svelte";
  import { createEditTool } from "$lib/edit/editTool";
  import { Selection } from "$lib/edit/selection";
  import { removeStamps } from "$lib/map/commands";
  import { createMap } from "$lib/map/document";
  import { Editor } from "$lib/map/editor";
  import { openMap, saveMap } from "$lib/map/file";
  import { createStampTool } from "$lib/stamps/stampTool";
  import TopBar from "$lib/ui/TopBar.svelte";

  const editor = new Editor(createMap("Untitled map", 30, 20));
  const selection = new Selection();
  let picked = $state<PickedAsset | null>(null);
  let editToggled = $state(false);
  let ctrlHeld = $state(false);

  // The top layer stands in for the active layer until there is a layer panel to choose one.
  const layerId = $derived($editor.map.layers.at(-1)?.id ?? null);
  const editing = $derived(editToggled || ctrlHeld);
  const tool = $derived.by(() => {
    if (!layerId) return null;
    if (editing) return createEditTool(editor, layerId, selection);
    return picked ? createStampTool(editor, picked, layerId) : null;
  });

  function pick(asset: PickedAsset | null) {
    picked = asset;
    if (asset) editToggled = false;
  }

  function isTyping(event: KeyboardEvent) {
    return event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Control" || event.key === "Meta") ctrlHeld = true;
    if (isTyping(event)) return;

    if (event.key === "Tab") {
      event.preventDefault();
      editToggled = !editToggled;
    } else if (event.key === "Escape") {
      if (editing) selection.set([]);
      else picked = null;
    } else if ((event.key === "Delete" || event.key === "Backspace") && editing && layerId && selection.ids.size) {
      editor.run(removeStamps(layerId, [...selection.ids]));
    }

    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if ((key === "z" && event.shiftKey) || key === "y") editor.redo();
    else if (key === "z") editor.undo();
    else if (key === "s") saveMap(editor, event.shiftKey);
    else if (key === "o") openMap(editor);
    else if (key === "a") selection.set(editor.map.layers.find((l) => l.id === layerId)?.stamps.map((s) => s.id) ?? []);
    else return;
    event.preventDefault();
  }

  function onKeyUp(event: KeyboardEvent) {
    if (event.key === "Control" || event.key === "Meta") ctrlHeld = false;
  }
</script>

<!-- A blur would otherwise leave Ctrl stuck down if it was released in another window. -->
<svelte:window onkeydown={onKeyDown} onkeyup={onKeyUp} onblur={() => (ctrlHeld = false)} />

<main>
  <TopBar {editor} {editing} onmode={(on) => (editToggled = on)} />
  <div class="body">
    <div class="workspace">
      <MapCanvas {editor} {tool} />
    </div>
    <AssetBrowser {picked} onpick={pick} />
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
