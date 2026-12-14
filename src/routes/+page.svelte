<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import AssetBrowser from "$lib/assets/AssetBrowser.svelte";
  import { librarySources } from "$lib/assets/library";
  import type { Pick, PickedAsset } from "$lib/assets/pick";
  import type { Point } from "$lib/canvas/viewport";
  import PickerWindow from "$lib/assets/PickerWindow.svelte";
  import { assetTabs } from "$lib/assets/tabs";
  import { createPickPrompt } from "$lib/assets/pickPrompt";
  import { Brush } from "$lib/brush/brush";
  import BrushBar from "$lib/brush/BrushBar.svelte";
  import { createBrushTool } from "$lib/brush/brushTool";
  import MapCanvas from "$lib/canvas/MapCanvas.svelte";
  import { editableFor } from "$lib/edit/editTarget";
  import { createEditTool } from "$lib/edit/editTool";
  import SelectionPanel from "$lib/edit/SelectionPanel.svelte";
  import { Clipboard } from "$lib/edit/clipboard.svelte";
  import { Selection } from "$lib/edit/selection";
  import { clipboardMenu, flipItems } from "$lib/edit/edits";
  import ExportDialog from "$lib/export/ExportDialog.svelte";
  import { GroupLibrary } from "$lib/groups/groupLibrary.svelte";
  import GroupPanel from "$lib/groups/GroupPanel.svelte";
  import { groupPick, toggleMember } from "$lib/groups/groups";
  import LabelEditor from "$lib/labels/LabelEditor.svelte";
  import LabelPanel from "$lib/labels/LabelPanel.svelte";
  import LayerPanel from "$lib/layers/LayerPanel.svelte";
  import { defaultLightSettings, type LightSettings } from "$lib/lighting/light";
  import { animationPreview } from "$lib/lighting/animationPreview.svelte";
  import LightBar from "$lib/lighting/LightBar.svelte";
  import PaintBar from "$lib/paint/PaintBar.svelte";
  import PaintMarkPanel from "$lib/paint/PaintMarkPanel.svelte";
  import { PaintMode } from "$lib/paint/paintMode.svelte";
  import { createLightTool } from "$lib/lighting/lightTool";
  import { removeLights, updateLights } from "$lib/map/commands";
  import { createMap, structureLayer, type Layer, type MapDocument } from "$lib/map/document";
  import { Editor } from "$lib/map/editor";
  import { confirmDiscard, openMap, openRecentMap, saveMap } from "$lib/map/file";
  import { recentMaps } from "$lib/map/recentMaps.svelte";
  import { keepRecoverable } from "$lib/map/session";
  import NewMapDialog from "$lib/map/NewMapDialog.svelte";
  import { defaultScatter } from "$lib/scatter/scatter";
  import ScatterBar from "$lib/scatter/ScatterBar.svelte";
  import { createScatterPainter } from "$lib/scatter/scatterPainter";
  import ScatterPreview from "$lib/scatter/ScatterPreview.svelte";
  import { Orientation } from "$lib/stamps/orientation";
  import PlaceBar from "$lib/stamps/PlaceBar.svelte";
  import PlaceHint from "$lib/stamps/PlaceHint.svelte";
  import { createStampTool } from "$lib/stamps/stampTool";
  import DoorPrompt from "$lib/structures/DoorPrompt.svelte";
  import StructureBar from "$lib/structures/StructureBar.svelte";
  import StructureEditor from "$lib/structures/StructureEditor.svelte";
  import { StructureMode, type StructureTool } from "$lib/structures/structureMode.svelte";
  import { pickedFrom } from "$lib/structures/structureSelection";
  import { shortcut, type MenuEntry } from "$lib/ui/menu";
  import { editKey, placeStampKey } from "$lib/ui/editKeys";
  import GridMenu from "$lib/grid/GridMenu.svelte";
  import { layerFor, topmostLayer } from "$lib/ui/modeLayers";
  import ToolBlocked from "$lib/ui/ToolBlocked.svelte";
  import type { Mode } from "$lib/ui/modes";
  import ViewportHeader from "$lib/ui/ViewportHeader.svelte";
  import TopBar from "$lib/ui/TopBar.svelte";

  const editor = new Editor(createMap("Untitled map", 30, 20));
  const selection = new Selection();
  const lightSelection = new Selection();
  const editSelection = new Selection();
  const clipboard = new Clipboard();
  const orientation = new Orientation();
  const groups = new GroupLibrary();
  const brush = new Brush();
  const structures = new StructureMode(editor);
  const paint = new PaintMode();
  const wallSelection = structures.wallSelection;
  const structureSelection = structures.selection;
  let picked = $state<Pick | null>(null);
  // Where a click with nothing to paint or scatter with asked for an asset.
  let pickPrompt = $state<{ point: Point; event: PointerEvent } | null>(null);
  let mode = $state<Mode>("place");
  // Tab leaves Edit mode for whichever mode it came from.
  let modeBeforeEdit: Mode = "place";
  let ctrlHeld = $state(false);
  let creatingMap = $state(false);
  let exporting = $state(false);
  let mapCanvas = $state<MapCanvas>();
  let chosenLayerId = $state<string | null>(null);
  let thumbnails = $state.raw(new Map<string, string>());
  let snapping = $state(true);
  // How big new stamps land, relative to their natural size of one image square per map square.
  let placeScale = $state(1);
  let placeBlocksLight = $state(false);
  let scatter = $state(defaultScatter());
  let showScatterPreview = $state(true);
  let lightSettings = $state(defaultLightSettings());

  // Falls back to a layer the mode can work on when the chosen one is gone, such as after undoing its creation or opening
  // another map.
  const layerId = $derived(
    $editor.map.layers.some((l) => l.id === chosenLayerId)
      ? chosenLayerId
      : (topmostLayer($editor.map.layers, modeKinds(mode))?.id ?? $editor.map.layers.at(-1)?.id ?? null),
  );
  const layerKind = $derived($editor.map.layers.find((l) => l.id === layerId)?.kind ?? null);
  // Tools stay off on a hidden or locked layer, so nothing lands somewhere it cannot be seen or was meant to be safe.
  const layerUsable = $derived.by(() => {
    const layer = $editor.map.layers.find((l) => l.id === layerId);
    return layer !== undefined && layer.visible && !layer.locked;
  });
  // Holding Ctrl borrows Edit mode for quick changes to stamps without leaving the current mode.
  const activeMode = $derived<Mode>(ctrlHeld && (mode === "place" || mode === "scatter") ? "edit" : mode);
  const usablePick = $derived(picked && picked.assets.length > 0 ? picked : null);
  // With nothing picked, Place mode selects and edits stamps, so a click on the map always does something.
  const editing = $derived(activeMode === "edit" || (activeMode === "place" && !usablePick));
  const lighting = $derived(activeMode === "light");
  const painting = $derived(activeMode === "paint");
  const drawingPaths = $derived(painting && layerKind === "paths");
  const paintArt = $derived(drawingPaths ? paint.pathArt : paint.pattern);
  const building = $derived(activeMode === "structure");
  const walling = $derived(building && structures.tool === "walls");
  // What the edit keys and menu entries act on: the active layer, when it is being edited.
  const editable = $derived(editing && layerUsable && layerId ? editableFor(editor, layerId) : null);
  // Stamps and lights keep the selections Place and Light mode work on; the other kinds share one of their own.
  const editingSelection = $derived(layerKind === "stamps" ? selection : layerKind === "lighting" ? lightSelection : editSelection);
  const hasSelection = $derived(
    editing
      ? $editingSelection.ids.size > 0
      : lighting
        ? $lightSelection.ids.size > 0
        : walling
          ? $wallSelection.ids.size > 0
          : building && $structureSelection.picked !== null,
  );
  // A copy, because edits change the light in place and Svelte only sees a new value as a change.
  const selectedLight = $derived.by(() => {
    const layer = $editor.map.layers.find((l) => l.id === layerId);
    const light = (lighting || editing) && layer?.kind === "lighting" ? layer.lights.find((l) => $lightSelection.ids.has(l.id)) : undefined;
    return light ? { ...light } : null;
  });
  // A number first, so a stroke's previews, which update the editor but not the cell size, leave the tool in place.
  const cellSize = $derived($editor.map.cellSize);
  const tool = $derived.by(() => {
    if (building) {
      const kind = structures.layerKind;
      if (kind && (layerKind !== kind || !layerUsable)) return null;
      return structures.createTool(layerId, brush, snapping, cellSize, placeScale);
    }
    if (!layerId || !layerUsable) return null;
    if (editing) return createEditTool(editor, layerId, (id) => editableFor(editor, id), editingSelection, clipboard, snapping, activateLayer);
    if (lighting) return layerKind === "lighting" ? createLightTool(editor, layerId, lightSelection, lightSettings) : null;
    if (painting) {
      if (layerKind !== "floor" && layerKind !== "paint" && layerKind !== "paths") return null;
      const tool = paint.createTool(editor, layerId, layerKind, brush, snapping, cellSize, placeScale);
      return tool ?? createPickPrompt((point, event) => (pickPrompt = { point, event }));
    }
    if (layerKind !== "stamps") return null;
    // Scatter works with nothing picked, so the eraser can clear everything under the brush.
    if (activeMode === "scatter") {
      if (!usablePick && !scatter.erase) return createPickPrompt((point, event) => (pickPrompt = { point, event }));
      const painter = createScatterPainter(editor, usablePick, layerId, placeScale, scatter);
      return createBrushTool(editor, brush, painter, scatter.erase, () => [
        { label: "Erase", checked: scatter.erase, action: () => (scatter = { ...scatter, erase: !scatter.erase }) },
        { label: "Stop Scattering", shortcut: "Esc", disabled: !usablePick, action: () => (picked = null) },
      ]);
    }
    return usablePick
      ? createStampTool(editor, usablePick, layerId, snapping, placeScale, orientation, placeBlocksLight, () => (picked = null))
      : null;
  });
  const groupMarks = $derived(
    groups.active && { name: groups.active.name, paths: new Set(groups.active.members.map((m) => m.path)) },
  );

  onMount(() => {
    groups.load();
    recentMaps.load();
    keepRecoverable(editor);
  });

  // Editing the group being placed from should change what gets placed, without re-picking it.
  $effect(() => {
    const all = groups.groups;
    const groupId = untrack(() => picked?.groupId);
    if (!groupId) return;
    const group = all.find((g) => g.id === groupId);
    if (!group) {
      picked = null;
      return;
    }
    librarySources().then((sources) => {
      if (picked?.groupId === group.id) picked = groupPick(group, all, sources);
    });
  });

  // The structure editor shows the room, door or window Edit mode picked.
  $effect(() => {
    const ids = $editSelection.ids;
    if (!editing || layerKind !== "structure" || !layerId) return;
    structureSelection.set(pickedFrom(structureLayer(editor.map, layerId).structures, ids));
  });

  const fileMenu = $derived<MenuEntry[]>([
    { label: "New…", shortcut: shortcut("N"), action: newMap },
    { label: "Open…", shortcut: shortcut("O"), action: () => openMap(editor) },
    ...recentMaps.paths.map((path) => ({ label: path.slice(path.search(/[^\\/]*$/)), action: () => openRecentMap(editor, path) })),
    "separator",
    { label: "Save", shortcut: shortcut("S"), action: () => saveMap(editor) },
    { label: "Save As…", shortcut: shortcut("S", true), action: () => saveMap(editor, true) },
    "separator",
    { label: "Export…", shortcut: shortcut("E"), action: () => (exporting = true) },
  ]);

  const editMenu = $derived<MenuEntry[]>([
    { label: "Undo", shortcut: shortcut("Z"), disabled: !$editor.canUndo, action: () => editor.undo() },
    { label: "Redo", shortcut: shortcut("Z", true), disabled: !$editor.canRedo, action: () => editor.redo() },
    "separator",
    ...clipboardMenu(editor, editable, $editingSelection, clipboard, snapping, () => mapCanvas?.cursor() ?? null),
    "separator",
    { label: "Select All", shortcut: shortcut("A"), disabled: !layerUsable, action: selectAll },
    { label: "Delete", shortcut: "Del", disabled: !hasSelection, action: deleteSelection },
    { label: "Flip", shortcut: "F", disabled: !editing || !hasSelection, action: flipSelection },
    "separator",
    {
      label: "Group Selected Assets",
      shortcut: shortcut("G"),
      disabled: !picked || picked.groupId !== null || picked.assets.length === 0,
      action: groupSelectedAssets,
    },
  ]);

  // The click that asked for an asset still counts once one is picked, so a fill or a dab lands where the builder clicked.
  async function chooseFromPrompt(asset: PickedAsset, prompt: { point: Point; event: PointerEvent }) {
    if (painting) paintArt.pick(asset);
    else pick({ groupId: null, assets: [asset] });
    await tick();
    tool?.down(prompt.point, prompt.event);
    tool?.up();
  }

  // Picking also moves off a layer stamps can't go on, such as the lighting layer a saved map opens on.
  function pick(next: Pick) {
    picked = next;
    chooseMode(mode === "place" || mode === "scatter" ? mode : "place");
  }

  // Paint mode paints crisp on a texture layer, soft on a paint layer and along curves on a path layer, Structure mode's
  // tools split between structure and texture layers, sight walls belong to the map rather than a layer, and Edit mode
  // works on any layer.
  function modeKinds(m: Mode): Layer["kind"][] {
    if (m === "light") return ["lighting"];
    if (m === "paint") return ["floor", "paint", "paths"];
    if (m === "structure") return structures.layerKind ? [structures.layerKind] : [];
    if (m === "edit") return ["stamps", "floor", "paint", "paths", "structure", "lighting", "labels"];
    return ["stamps"];
  }

  // Changing mode moves to a layer it can work on, making one if the map has none.
  function followLayer(kinds: Layer["kind"][]) {
    if (kinds.length === 0 || (layerKind && kinds.includes(layerKind) && layerUsable)) return;
    chosenLayerId = layerFor(editor, kinds);
  }

  function chooseMode(next: Mode) {
    followLayer(modeKinds(next));
    mode = next;
  }

  function chooseStructureTool(next: StructureTool) {
    structures.use(next);
    followLayer(modeKinds("structure"));
  }

  // Edit mode works on every kind of layer, so it stays, and Tab leaves it for the mode the layer belongs to.
  function activateLayer(id: string) {
    chosenLayerId = id;
    const kind = editor.map.layers.find((l) => l.id === id)?.kind;
    const next = kind ? layerMode(kind, mode === "edit" ? modeBeforeEdit : mode) : mode;
    if (kind === "structure" && structures.layerKind !== "structure") structures.tool = "room";
    if (next === "edit" && mode !== "edit") modeBeforeEdit = mode;
    if (mode === "edit" && next !== "edit") modeBeforeEdit = next;
    else mode = next;
  }

  // Pattern, paint and path layers open Paint mode, unless Structure mode is already painting floors on a pattern layer.
  // Labels have no mode of their own, so they open Edit mode.
  function layerMode(kind: Layer["kind"], current: Mode): Mode {
    if (kind === "labels") return "edit";
    if (kind === "stamps") return current === "light" || current === "paint" || current === "structure" ? "place" : current;
    const paintingFloors = current === "structure" && structures.tool === "floor";
    if (kind === "paint" || kind === "paths" || (kind === "floor" && !paintingFloors)) return "paint";
    return kind === "lighting" ? "light" : "structure";
  }

  // With a light selected the bar edits it; otherwise it sets up the next light drawn.
  function changeLight(changes: Partial<LightSettings>, done: boolean) {
    if (!selectedLight || !layerId) {
      lightSettings = { ...lightSettings, ...changes };
      return;
    }
    editor.preview(updateLights(layerId, new Map([[selectedLight.id, changes]])));
    if (done) editor.commitPreview();
  }

  function groupSelectedAssets() {
    if (!picked || picked.groupId || picked.assets.length === 0) return;
    const group = groups.add(picked.assets.map((a) => a.path));
    picked = { ...picked, groupId: group.id };
  }

  function toggleGroupMember(path: string) {
    if (groups.active) groups.update(toggleMember(groups.active, path));
  }

  async function newMap() {
    if (await confirmDiscard(editor)) creatingMap = true;
  }

  function createNewMap(map: MapDocument) {
    creatingMap = false;
    selection.set([]);
    editor.open(map, null);
  }

  // Light mode can work on every light at once. Elsewhere only Edit mode can, so selecting everything goes there.
  function selectAll() {
    if (!layerId || !layerUsable) return;
    const ids = editableFor(editor, layerId).ids();
    if (lighting) return lightSelection.set(ids);
    if (!editing) chooseMode("edit");
    editingSelection.set(ids);
  }

  function deleteSelection() {
    if (building) return structures.deleteSelected(layerKind === "structure" ? layerId : null);
    if (!layerId) return;
    if (lighting && lightSelection.ids.size) editor.run(removeLights(layerId, [...lightSelection.ids]));
    else if (editable && editingSelection.ids.size) editor.run(editable.remove([...editingSelection.ids]));
  }

  function flipSelection() {
    if (editable) flipItems(editor, editable, editingSelection);
  }

  function isTyping(event: KeyboardEvent) {
    return event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Control" || event.key === "Meta") ctrlHeld = true;
    if (creatingMap || exporting || isTyping(event)) return;
    const cursor = mapCanvas?.cursor() ?? null;
    const used = editable
      ? editKey(event, { editor, layer: editable, selection: editingSelection, clipboard, snap: snapping, cursor })
      : activeMode === "place" && usablePick !== null && placeStampKey(event, orientation);
    if (used) {
      event.preventDefault();
      return;
    }

    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase();
      if ((key === "z" && event.shiftKey) || key === "y") editor.redo();
      else if (key === "z") editor.undo();
      else if (key === "n") newMap();
      else if (key === "o") openMap(editor);
      else if (key === "s") saveMap(editor, event.shiftKey);
      else if (key === "e") exporting = true;
      else if (key === "a") selectAll();
      else if (key === "g") groupSelectedAssets();
      else return;
      event.preventDefault();
      return;
    }

    if (event.key === "Tab") {
      event.preventDefault();
      if (event.shiftKey) snapping = !snapping;
      else if (mode === "edit") chooseMode(modeBeforeEdit);
      else {
        modeBeforeEdit = mode;
        chooseMode("edit");
      }
    } else if (
      (activeMode === "scatter" || painting || (building && structures.tool === "floor")) &&
      (event.key === "[" || event.key === "]")
    ) {
      brush.step(event.key === "]" ? 1 : -1);
    } else if (event.key === "Escape") {
      if (activeMode === "edit" || (editing && editingSelection.ids.size > 0)) editingSelection.set([]);
      else if (lighting) lightSelection.set([]);
      else if (building) structures.escape();
      else {
        picked = null;
        groups.activeId = null;
      }
    } else if ((editing || lighting || building) && (event.key === "Delete" || event.key === "Backspace")) {
      deleteSelection();
    }
  }

  function onKeyUp(event: KeyboardEvent) {
    if (event.key === "Control" || event.key === "Meta") ctrlHeld = false;
  }
</script>

<!-- A blur would otherwise leave Ctrl stuck down if it was released in another window. -->
<svelte:window onkeydown={onKeyDown} onkeyup={onKeyUp} onblur={() => (ctrlHeld = false)} />

<main>
  <TopBar {editor} {fileMenu} {editMenu} />
  <div class="body">
    <div class="workspace">
      <MapCanvas bind:this={mapCanvas} {editor} {tool} animating={lighting && animationPreview.on} onthumbnails={(t) => (thumbnails = t)} />
      <ViewportHeader
        {editor}
        mode={activeMode}
        {snapping}
        onmode={chooseMode}
        onsnapping={(on) => (snapping = on)}
      >
        {#if activeMode === "scatter"}
          <BrushBar {brush} />
          <ScatterBar bind:settings={scatter} />
          <PlaceHint hint="scattering" />
        {:else if activeMode === "place"}
          <PlaceBar bind:blocksLight={placeBlocksLight} />
          <PlaceHint hint={usablePick ? "placing" : "selecting"} />
        {:else if painting}
          <PaintBar
            {paint}
            {brush}
            soft={layerKind === "paint"}
            {drawingPaths}
            ondrawpaths={(paths) => followLayer(paths ? ["paths"] : ["floor", "paint"])}
          />
        {:else if building}
          <StructureBar mode={structures} {editor} {brush} ontool={chooseStructureTool} />
        {:else if lighting || (editing && selectedLight)}
          <LightBar
            light={selectedLight ?? lightSettings}
            editing={selectedLight !== null}
            cellSize={$editor.map.cellSize}
            onchange={changeLight}
          />
        {/if}
        {#if !tool}
          <ToolBlocked
            {editor}
            {layerId}
            kinds={modeKinds(activeMode)}
            onlayer={(id) => (chosenLayerId = id)}
          />
        {/if}
      </ViewportHeader>
      <GridMenu {editor} />
      {#if (building || editing) && layerId && layerKind === "structure"}
        <StructureEditor
          {editor}
          {layerId}
          mode={structures}
          selection={structureSelection}
          scale={placeScale}
          onkind={(kind) => (structures.browsing = kind)}
          ontool={chooseStructureTool}
        />
      {/if}
      {#if building && structures.question}
        <DoorPrompt onanswer={(join) => structures.answer(join)} />
      {/if}
      <LabelEditor />
      {#if activeMode === "scatter"}
        <ScatterPreview
          {editor}
          {brush}
          pick={usablePick}
          settings={scatter}
          {placeScale}
          open={showScatterPreview}
          ontoggle={() => (showScatterPreview = !showScatterPreview)}
        />
      {/if}
    </div>
    <div class="sidebar">
      <LayerPanel {editor} {thumbnails} activeLayerId={layerId} onactivate={activateLayer} />
      {#if editing && layerId && layerUsable && layerKind === "paint"}
        <PaintMarkPanel {editor} selection={editSelection} {layerId} />
      {:else if editing && layerId && layerUsable && layerKind === "stamps"}
        <SelectionPanel {editor} {selection} {layerId} />
      {:else if editing && layerId && layerUsable && layerKind === "labels"}
        <LabelPanel {editor} selection={editSelection} {layerId} />
      {/if}
      <GroupPanel
        library={groups}
        {picked}
        onpick={pick}
        onstopplacing={() => (picked = null)}
      />
      <AssetBrowser
        kind={drawingPaths ? "paths" : painting ? "patterns" : building ? structures.browsing : "objects"}
        tabs={assetTabs(activeMode, structures.tool, structures.browsing, drawingPaths)}
        onkind={(kind) => (structures.browsing = kind)}
        {picked}
        onpick={pick}
        choice={painting ? paintArt.asset : building ? structures.art(structures.browsing).asset : null}
        onchoose={(asset) =>
          painting ? paintArt.pick(asset) : structures.choose(structures.browsing, asset, layerId, cellSize, placeScale)}
        group={building || painting ? null : groupMarks}
        ontogglemember={toggleGroupMember}
        scale={placeScale}
        onscale={(s) => (placeScale = s)}
      />
    </div>
  </div>
</main>

{#if pickPrompt}
  {@const prompt = pickPrompt}
  <PickerWindow
    x={prompt.event.clientX}
    y={prompt.event.clientY}
    tab={assetTabs(activeMode, structures.tool, structures.browsing, drawingPaths)[0]}
    message={drawingPaths
      ? "No path art selected. Pick some to draw with."
      : painting
        ? "No texture selected. Pick one to paint with."
        : "No asset selected. Pick one to scatter."}
    onchoose={(asset) => chooseFromPrompt(asset, prompt)}
    onclose={() => (pickPrompt = null)}
  />
{/if}

{#if exporting && mapCanvas}
  <ExportDialog map={editor.map} renderTile={mapCanvas.renderMapTile} onclose={() => (exporting = false)} />
{/if}

{#if creatingMap}
  <NewMapDialog oncreate={createNewMap} oncancel={() => (creatingMap = false)} />
{/if}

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

  .sidebar {
    display: flex;
    flex-direction: column;
    width: 300px;
    border-left: 1px solid #33363e;
  }

  .workspace {
    position: relative;
    flex: 1;
  }
</style>
