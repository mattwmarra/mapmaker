<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import { menuItem } from "$lib/actions/action";
  import { actions } from "$lib/actions/actions.svelte";
  import { checkMapAction, flowViewAction } from "$lib/analysis/analysisActions";
  import CheckPanel from "$lib/analysis/CheckPanel.svelte";
  import FlowPanel from "$lib/analysis/FlowPanel.svelte";
  import AssetBrowser from "$lib/assets/AssetBrowser.svelte";
  import LibraryColumn from "$lib/assets/LibraryColumn.svelte";
  import LibraryDialog from "$lib/assets/LibraryDialog.svelte";
  import { librarySources, type Source } from "$lib/assets/library";
  import { sourceFor, type Pick, type PickedAsset } from "$lib/assets/pick";
  import type { Point } from "$lib/canvas/viewport";
  import PickerWindow from "$lib/assets/PickerWindow.svelte";
  import { assetTabs } from "$lib/assets/tabs";
  import { createPickPrompt, promptOnEmptyClick } from "$lib/assets/pickPrompt";
  import { Brush } from "$lib/brush/brush";
  import { brushActions, eraseAction } from "$lib/brush/brushActions";
  import BrushBar from "$lib/brush/BrushBar.svelte";
  import MapCanvas from "$lib/canvas/MapCanvas.svelte";
  import { editableFor } from "$lib/edit/editTarget";
  import { createEditTool } from "$lib/edit/editTool";
  import SelectionPanel from "$lib/edit/SelectionPanel.svelte";
  import { Clipboard } from "$lib/edit/clipboard.svelte";
  import { Selection } from "$lib/edit/selection";
  import { editActions, selectionActions } from "$lib/edit/editActions";
  import { clipboardMenu, flipItems } from "$lib/edit/edits";
  import ExportDialog from "$lib/export/ExportDialog.svelte";
  import { drawingActions } from "$lib/floors/drawingActions";
  import { groupAssetsAction } from "$lib/groups/groupActions";
  import { GroupLibrary } from "$lib/groups/groupLibrary.svelte";
  import GroupPanel from "$lib/groups/GroupPanel.svelte";
  import { groupPick, toggleMember } from "$lib/groups/groups";
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import KeybindingsDialog from "$lib/hotkeys/KeybindingsDialog.svelte";
  import LabelEditor from "$lib/labels/LabelEditor.svelte";
  import LabelPanel from "$lib/labels/LabelPanel.svelte";
  import { createGroupMoveTool } from "$lib/layerGroups/groupMove";
  import LayerPanel from "$lib/layers/LayerPanel.svelte";
  import type { LightSettings } from "$lib/lighting/light";
  import { LightMode } from "$lib/lighting/lightMode.svelte";
  import { createMaskTool, maskActions, masking } from "$lib/masks/masking.svelte";
  import MaskBar from "$lib/masks/MaskBar.svelte";
  import { lightActions, lightShapeActions } from "$lib/lighting/lightActions";
  import { animationPreview } from "$lib/lighting/animationPreview.svelte";
  import LightBar from "$lib/lighting/LightBar.svelte";
  import PaintBar from "$lib/paint/PaintBar.svelte";
  import PaintMarkPanel from "$lib/paint/PaintMarkPanel.svelte";
  import PathBar from "$lib/paths/PathBar.svelte";
  import Palette from "$lib/palette/Palette.svelte";
  import ToolHints from "$lib/palette/ToolHints.svelte";
  import { PathMode } from "$lib/paths/pathMode.svelte";
  import PathPanel from "$lib/paths/PathPanel.svelte";
  import { PaintMode } from "$lib/paint/paintMode.svelte";
  import { visionHeld } from "$lib/lighting/vision.svelte";
  import { removeLights } from "$lib/map/commands";
  import { createMap, layerLocked, layerShown, structureLayer, type Layer, type MapDocument } from "$lib/map/document";
  import { Editor } from "$lib/map/editor";
  import { confirmDiscard, openRecentMap } from "$lib/map/file";
  import { mapActions } from "$lib/map/mapActions";
  import { recentMaps } from "$lib/map/recentMaps.svelte";
  import { keepRecoverable } from "$lib/map/session";
  import NewMapDialog from "$lib/map/NewMapDialog.svelte";
  import ScatterBar from "$lib/scatter/ScatterBar.svelte";
  import ScatterPreview from "$lib/scatter/ScatterPreview.svelte";
  import { ScatterMode } from "$lib/scatter/scatterMode.svelte";
  import StrokePanel from "$lib/scatter/StrokePanel.svelte";
  import { withNextStampGizmo, type ShownStamp } from "$lib/stamps/nextStampGizmo";
  import { Orientation } from "$lib/stamps/orientation";
  import { PlaceOrder } from "$lib/stamps/placeOrder";
  import PlaceBar from "$lib/stamps/PlaceBar.svelte";
  import { stampActions } from "$lib/stamps/stampActions";
  import { createStampTool } from "$lib/stamps/stampTool";
  import DoorPrompt from "$lib/structures/DoorPrompt.svelte";
  import StructureBar from "$lib/structures/StructureBar.svelte";
  import StructureEditor from "$lib/structures/StructureEditor.svelte";
  import { StructureMode, type StructureTool } from "$lib/structures/structureMode.svelte";
  import { structureActions } from "$lib/structures/structureActions";
  import { pickedFrom } from "$lib/structures/structureSelection";
  import { swapActions } from "$lib/swap/swapActions";
  import TraitsDialog from "$lib/traits/TraitsDialog.svelte";
  import type { MenuEntry } from "$lib/ui/menu";
  import { gridActions } from "$lib/grid/gridActions";
  import { layerFor, layerKindsFor, layerMode, topmostLayer } from "$lib/ui/modeLayers";
  import ToolBlocked from "$lib/ui/ToolBlocked.svelte";
  import { ModeSwitch } from "$lib/ui/modeSwitch.svelte";
  import { keyScopes, modeActions, type Mode } from "$lib/ui/modes";
  import ModeBar from "$lib/ui/ModeBar.svelte";
  import ViewportHeader from "$lib/ui/ViewportHeader.svelte";
  import TopBar from "$lib/ui/TopBar.svelte";

  const editor = new Editor(createMap("Untitled map", 30, 20));
  const selection = new Selection();
  const editSelection = new Selection();
  const clipboard = new Clipboard();
  const orientation = new Orientation();
  const placeOrder = new PlaceOrder(() => usablePick);
  // Where Place mode last showed the next stamp. Not state, since it is only read when Ctrl swaps in the Edit tool.
  let shownStamp: ShownStamp | null = null;
  const groups = new GroupLibrary();
  const brush = new Brush();
  const structures = new StructureMode(editor);
  const paint = new PaintMode();
  const paths = new PathMode();
  const lights = new LightMode();
  const scatter = new ScatterMode(editor);
  const lightSelection = lights.selection;
  const modeKinds = (m: Mode) => layerKindsFor(m, structures.layerKind);
  const wallSelection = structures.wallSelection;
  const structureSelection = structures.selection;
  let picked = $state<Pick | null>(null);
  // Where a click with nothing to paint or scatter with asked for an asset.
  let pickPrompt = $state<{ point: Point; event: PointerEvent } | null>(null);
  // Switching for good moves to a layer the mode can work on, making one if the map has none.
  const modeSwitch = new ModeSwitch((next) => followLayer(modeKinds(next)));
  let creatingMap = $state(false);
  let editingKeys = $state(false);
  let managingLibrary = $state(false);
  let exporting = $state(false);
  let mapCanvas = $state<MapCanvas>();
  let chosenLayerId = $state<string | null>(null);
  let chosenGroupId = $state<string | null>(null);
  let thumbnails = $state.raw(new Map<string, string>());
  let snapping = $state(true);
  // How big new stamps land, relative to their natural size of one image square per map square.
  // The next stamp holds it, so Alt+scroll and Ctrl's handles can size it, and the Scale field and other modes follow.
  let placeScale = $state(orientation.scale);
  orientation.subscribe((o) => (placeScale = o.scale));
  let placeBlocksLight = $state(false);

  const activeMode = $derived(modeSwitch.active);
  // A borrowed mode works on the topmost layer it can without making one, and the chosen layer comes back with the
  // chosen mode.
  const borrowedLayerId = $derived.by(() => {
    if (modeSwitch.borrowed.length === 0) return null;
    const kinds = modeKinds(activeMode);
    const chosen = $editor.map.layers.find((l) => l.id === chosenLayerId);
    if (chosen && kinds.includes(chosen.kind) && layerShown($editor.map, chosen) && !layerLocked($editor.map, chosen)) return null;
    return topmostLayer($editor.map, kinds)?.id ?? null;
  });
  // Falls back to a layer the mode can work on when the chosen one is gone, such as after undoing its creation or opening
  // another map.
  const layerId = $derived(
    borrowedLayerId ??
      ($editor.map.layers.some((l) => l.id === chosenLayerId)
        ? chosenLayerId
        : (topmostLayer($editor.map, modeKinds(modeSwitch.mode))?.id ?? $editor.map.layers.at(-1)?.id ?? null)),
  );
  const layerKind = $derived($editor.map.layers.find((l) => l.id === layerId)?.kind ?? null);
  // The active layer's mask, while it is the target of brushes and shapes in place of the layer itself.
  const maskTarget = $derived.by(() => {
    const layer = $editor.map.layers.find((l) => l.id === layerId);
    return layer?.mask && masking.layerId === layer.id ? layer : null;
  });
  // Tools stay off on a hidden or locked layer, so nothing lands somewhere it cannot be seen or was meant to be safe.
  const layerUsable = $derived.by(() => {
    const layer = $editor.map.layers.find((l) => l.id === layerId);
    return layer !== undefined && layerShown($editor.map, layer) && !layerLocked($editor.map, layer);
  });
  const usablePick = $derived(picked && picked.assets.length > 0 ? picked : null);
  // With nothing picked, Place mode selects and edits stamps, so a click on the map always does something.
  const editing = $derived(activeMode === "edit" || (activeMode === "place" && !usablePick));
  // A group picked in the layer panel, which Edit mode moves as one in place of the active layer's items.
  const groupId = $derived(editing && $editor.map.groups.some((g) => g.id === chosenGroupId) ? chosenGroupId : null);
  const groupUsable = $derived.by(() => {
    const group = $editor.map.groups.find((g) => g.id === groupId);
    return group !== undefined && group.visible && !group.locked;
  });
  const lighting = $derived(activeMode === "light");
  const painting = $derived(activeMode === "paint");
  const drawingPaths = $derived(activeMode === "path");
  // The art Paint or Path mode lays down, which the asset browser picks while either is on.
  const modeArt = $derived(drawingPaths ? paths.art : painting ? paint.pattern : null);
  const building = $derived(activeMode === "structure");
  const walling = $derived(building && structures.tool === "walls");
  // A structure's art is picked in the structure editor's picker, whichever mode asks for it.
  const editableOf = (id: string) => editableFor(editor, id, (kind) => (structures.picking = kind));
  // What the edit keys and menu entries act on: the active layer, when it is being edited.
  const editable = $derived(editing && !groupId && layerUsable && layerId ? editableOf(layerId) : null);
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
  // Every tool that puts art down asks for some when a click finds none picked.
  const askForArt = (point: Point, event: PointerEvent) => (pickPrompt = { point, event });
  const tool = $derived.by(() => {
    if (maskTarget) return layerUsable ? createMaskTool(editor, maskTarget.id, brush, snapping) : null;
    if (building) {
      const kind = structures.layerKind;
      if (kind && (layerKind !== kind || !layerUsable)) return null;
      const tool = structures.createTool(layerId, brush, snapping, cellSize, placeScale);
      return tool ?? (structures.tool === "floor" && layerId ? createPickPrompt(askForArt) : null);
    }
    if (groupId) return groupUsable ? createGroupMoveTool(editor, groupId, editableOf, snapping) : null;
    if (!layerId || !layerUsable) return null;
    if (editing) {
      const edit = createEditTool(editor, layerId, editableOf, editingSelection, clipboard, snapping, activateLayer);
      if (activeMode === "place") return promptOnEmptyClick(edit, () => editingSelection.ids.size === 0, askForArt);
      // Ctrl borrowed Edit while placing, so the next stamp stays on show to be turned and sized by hand.
      return modeSwitch.mode === "place" && shownStamp ? withNextStampGizmo(edit, shownStamp, orientation) : edit;
    }
    if (lighting) return layerKind === "lighting" ? lights.createTool(editor, layerId) : null;
    if (drawingPaths) {
      if (layerKind !== "paths") return null;
      const tool = paths.createTool(editor, layerId, snapping, cellSize, placeScale);
      return tool ?? createPickPrompt(askForArt);
    }
    if (painting) {
      if (layerKind !== "floor" && layerKind !== "paint" && layerKind !== "water") return null;
      const tool = paint.createTool(editor, layerId, layerKind, brush, snapping, cellSize, placeScale);
      return tool ?? createPickPrompt(askForArt);
    }
    if (layerKind !== "stamps") return null;
    if (activeMode === "scatter") {
      const tool = scatter.createTool(editor, layerId, usablePick, brush, placeScale, () => (picked = null));
      return tool ?? createPickPrompt(askForArt);
    }
    return usablePick
      ? createStampTool(editor, usablePick, layerId, snapping, orientation, placeOrder, placeBlocksLight, () => (picked = null), (shown) => (shownStamp = shown))
      : null;
  });
  const groupMarks = $derived(
    groups.active && { name: groups.active.name, paths: new Set(groups.active.members.map((m) => m.path)) },
  );

  // A picked group takes none of Edit mode's keys for items, since it moves only by dragging.
  const scopes = $derived(
    maskTarget
      ? ["global", "mask"]
      : groupId
        ? ["global", "edit.group"]
        : keyScopes(activeMode, usablePick !== null, structures.tool),
  );
  const map = mapActions(editor, newMap, () => (exporting = true));
  const selectionKeys = selectionActions({
    escape,
    remove: deleteSelection,
    canRemove: () => hasSelection,
    selectAll,
    canSelectAll: () => layerUsable,
  });
  const groupAssets = groupAssetsAction(() => picked, groupSelectedAssets);
  // Each mode's key steps through these once the mode is active, and the bars show them.
  const paintDrawings = drawingActions("paint", "paint", () => paint.settings);
  const structureTools = structureActions(() => structures.tool, chooseStructureTool);
  const lightShapes = lightShapeActions(() => selectedLight ?? lights.settings, changeLight);

  onMount(() => {
    groups.load();
    recentMaps.load();
    hotkeys.load();
    keepRecoverable(editor);
    return actions.register([
      ...Object.values(map),
      ...Object.values(selectionKeys),
      groupAssets,
      checkMapAction,
      flowViewAction,
      ...modeActions(modeSwitch, { paint: paintDrawings, structure: structureTools, light: lightShapes }),
      ...paintDrawings,
      ...drawingActions("floor", "structure.floor", () => structures.floorSettings),
      ...structureTools,
      ...lightShapes,
      ...gridActions(() => snapping, (on) => (snapping = on)),
      ...brushActions(brush),
      ...maskActions,
      eraseAction("scatter.erase", "scatter", () => scatter.settings),
      eraseAction("paint.erase", "paint", () => paint.settings),
      eraseAction("floor.erase", "structure.floor", () => structures.floorSettings),
      ...editActions({
        editor,
        clipboard,
        layer: () => editable,
        selection: () => editingSelection,
        snap: () => snapping,
        cursor: () => mapCanvas?.cursor() ?? null,
      }),
      ...stampActions(orientation, placeOrder),
      ...swapActions({ editor, selection, layer: () => editable, picked: () => usablePick }),
      ...lightActions(() => selectedLight ?? lights.settings, changeLight, visionHeld),
    ]);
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
    menuItem(map.create),
    menuItem(map.open),
    ...recentMaps.paths.map((path) => ({ label: path.slice(path.search(/[^\\/]*$/)), action: () => openRecentMap(editor, path) })),
    "separator",
    menuItem(map.save),
    menuItem(map.saveAs),
    "separator",
    menuItem(checkMapAction),
    menuItem(map.exportMap),
    "separator",
    { label: "Asset library…", action: () => (managingLibrary = true) },
    { label: "Keybindings…", action: () => (editingKeys = true) },
  ]);

  // The editor is only reactive as $editor, so Undo and Redo read it here rather than through their actions.
  const editMenu = $derived<MenuEntry[]>([
    { ...menuItem(map.undo), disabled: !$editor.canUndo },
    { ...menuItem(map.redo), disabled: !$editor.canRedo },
    "separator",
    ...clipboardMenu(editor, editable, $editingSelection, clipboard, snapping, () => mapCanvas?.cursor() ?? null),
    "separator",
    menuItem(selectionKeys.selectAll),
    menuItem(selectionKeys.remove),
    { label: "Flip", shortcutId: "selection.flip", disabled: !editing || !hasSelection, action: flipSelection },
    "separator",
    menuItem(groupAssets),
  ]);

  // The click that asked for an asset still counts once one is picked, so a fill or a dab lands where the builder clicked.
  async function chooseFromPrompt(asset: PickedAsset, prompt: { point: Point; event: PointerEvent }) {
    if (modeArt) modeArt.pick(asset);
    else if (building) await structures.choose(structures.browsing, asset, layerId, cellSize, placeScale);
    else pick({ groupId: null, assets: [asset] });
    await tick();
    tool?.down(prompt.point, prompt.event);
    tool?.up();
  }

  // Picking also moves off a layer stamps can't go on, such as the lighting layer a saved map opens on. With stamps
  // selected in Edit mode the pick is art to swap in, so it stays.
  function pick(next: Pick) {
    picked = next;
    const { mode } = modeSwitch;
    const swapping = mode === "edit" && layerKind === "stamps" && selection.ids.size > 0;
    modeSwitch.choose(mode === "place" || mode === "scatter" || swapping ? mode : "place");
  }


  function resizePick(sources: Source[]) {
    if (!picked) return;
    const assets = picked.assets.map((a) => ({ ...a, pixelsPerCell: sourceFor(a.path, sources)?.pixelsPerCell ?? a.pixelsPerCell }));
    picked = { ...picked, assets };
  }

  // Changing mode moves to a layer it can work on, making one if the map has none.
  function followLayer(kinds: Layer["kind"][]) {
    if (kinds.length === 0 || (layerKind && kinds.includes(layerKind) && layerUsable)) return;
    chosenLayerId = layerFor(editor, kinds);
  }

  // A group moves in Edit mode, as a layer's items do.
  function activateGroup(id: string) {
    chosenGroupId = id;
    modeSwitch.set("edit");
  }

  // The room panel shows in Edit mode too, and its buttons pick a tool only Structure mode draws with.
  function chooseStructureTool(next: StructureTool) {
    structures.use(next);
    modeSwitch.choose("structure");
  }

  // Edit mode works on every kind of layer, so it stays, and Tab leaves it for the mode the layer belongs to.
  function activateLayer(id: string) {
    chosenLayerId = id;
    chosenGroupId = null;
    const kind = editor.map.layers.find((l) => l.id === id)?.kind;
    const { mode, previous } = modeSwitch;
    const next = kind ? layerMode(kind, mode === "edit" ? previous : mode, structures.tool) : mode;
    if (kind === "structure" && structures.layerKind !== "structure") structures.tool = "room";
    if (mode === "edit" && next !== "edit") modeSwitch.previous = next;
    else modeSwitch.set(next);
  }

  function changeLight(changes: Partial<LightSettings>, done: boolean) {
    lights.change(editor, layerId, selectedLight, changes, done);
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
    const ids = editableOf(layerId).ids();
    if (lighting) return lightSelection.set(ids);
    if (!editing) modeSwitch.choose("edit");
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

  function escape() {
    if (activeMode === "edit" || (editing && editingSelection.ids.size > 0)) editingSelection.set([]);
    else if (lighting) lightSelection.set([]);
    else if (building) structures.escape();
    else {
      picked = null;
      groups.activeId = null;
    }
  }

</script>

<!-- A blur would otherwise leave a held key, such as Ctrl, stuck down if it was let go in another window. -->
<svelte:window
  onkeydown={(e) => hotkeys.keydown(e, scopes)}
  onkeyup={(e) => hotkeys.keyup(e)}
  onblur={() => hotkeys.releaseAll()}
  onpointerdowncapture={() => hotkeys.used()}
/>

<main>
  <TopBar {editor} {fileMenu} {editMenu} />
  <div class="body">
    <LibraryColumn onmanage={() => (managingLibrary = true)}>
      <GroupPanel
        library={groups}
        {picked}
        onpick={pick}
        onstopplacing={() => (picked = null)}
      />
      <AssetBrowser
        kind={drawingPaths ? "paths" : painting ? "patterns" : building ? structures.browsing : "objects"}
        tabs={assetTabs(activeMode, structures.tool, structures.browsing)}
        onkind={(kind) => (structures.browsing = kind)}
        {picked}
        onpick={pick}
        choice={modeArt ? modeArt.asset : building ? structures.art(structures.browsing).asset : null}
        onchoose={(asset) =>
          modeArt ? modeArt.pick(asset) : structures.choose(structures.browsing, asset, layerId, cellSize, placeScale)}
        group={building || modeArt ? null : groupMarks}
        ontogglemember={toggleGroupMember}
        scale={placeScale}
        onscale={(s) => orientation.resize(s)}
        onmanage={() => (managingLibrary = true)}
      />
    </LibraryColumn>
    <ModeBar chosen={modeSwitch.mode} active={activeMode} onmode={(next) => modeSwitch.choose(next)} />
    <div class="workspace">
      <ViewportHeader {editor} mode={activeMode} {snapping} onsnapping={(on) => (snapping = on)}>
        {#if maskTarget}
          <MaskBar {brush} layerName={maskTarget.name} />
        {:else if activeMode === "scatter"}
          <BrushBar {brush} />
          <ScatterBar bind:settings={scatter.settings} />
        {:else if activeMode === "place"}
          <PlaceBar bind:blocksLight={placeBlocksLight} order={usablePick ? placeOrder : null} />
        {:else if painting}
          <PaintBar {paint} {brush} {layerKind} onkinds={followLayer} />
        {:else if drawingPaths}
          <PathBar bind:settings={paths.settings} art={paths.art} />
        {:else if building}
          <StructureBar mode={structures} {editor} {brush} tools={structureTools} />
        {:else if lighting || (editing && selectedLight)}
          <LightBar
            light={selectedLight ?? lights.settings}
            editing={selectedLight !== null}
            cellSize={$editor.map.cellSize}
            shapes={lightShapes}
            onchange={changeLight}
          />
        {/if}
        {#if !tool}
          <!-- A picked group is held back by its own hiding and locking, which any of its layers reports. -->
          <ToolBlocked
            {editor}
            layerId={groupId ? $editor.map.layers.find((l) => l.group === groupId)!.id : layerId}
            kinds={modeKinds(activeMode)}
            onlayer={(id) => (chosenLayerId = id)}
          />
        {/if}
      </ViewportHeader>
      <div class="viewport">
        <MapCanvas bind:this={mapCanvas} {editor} {tool} animating={lighting && animationPreview.on} onthumbnails={(t) => (thumbnails = t)} />
        {#if (building || editing) && layerId && layerKind === "structure"}
          <StructureEditor
            {editor}
            {layerId}
            mode={structures}
            selection={structureSelection}
            {editing}
            scale={placeScale}
            onkind={(kind) => (structures.browsing = kind)}
            ontool={chooseStructureTool}
          />
        {/if}
        {#if building && structures.question}
          <DoorPrompt onanswer={(join) => structures.answer(join)} />
        {/if}
        <LabelEditor />
        <FlowPanel />
        <CheckPanel {editor} />
        {#if activeMode === "scatter"}
          <ScatterPreview
            {editor}
            {brush}
            pick={usablePick}
            settings={scatter.settings}
            {placeScale}
            open={scatter.previewOpen}
            ontoggle={() => (scatter.previewOpen = !scatter.previewOpen)}
          />
          <StrokePanel lastStroke={scatter.lastStroke} />
        {/if}
      </div>
      <ToolHints {scopes} />
    </div>
    <div class="sidebar">
      <LayerPanel
        {editor}
        {thumbnails}
        activeLayerId={layerId}
        activeGroupId={groupId}
        onactivate={activateLayer}
        onactivategroup={activateGroup}
      />
      {#if editing && layerId && layerUsable && layerKind === "paint"}
        <PaintMarkPanel {editor} selection={editSelection} {layerId} />
      {:else if editing && layerId && layerUsable && layerKind === "stamps"}
        <SelectionPanel {editor} {selection} picked={usablePick} snap={snapping} />
      {:else if editing && layerId && layerUsable && layerKind === "labels"}
        <LabelPanel {editor} selection={editSelection} {layerId} />
      {:else if editing && layerId && layerUsable && layerKind === "paths"}
        <PathPanel {editor} selection={editSelection} {layerId} />
      {/if}
    </div>
  </div>
</main>

{#if pickPrompt}
  {@const prompt = pickPrompt}
  <PickerWindow
    x={prompt.event.clientX}
    y={prompt.event.clientY}
    tab={assetTabs(activeMode, structures.tool, structures.browsing)[0]}
    message={drawingPaths
      ? "No path art selected. Pick some to draw with."
      : painting || building
        ? "No texture selected. Pick one to paint with."
        : activeMode === "place"
          ? "No asset selected. Pick one to place."
          : "No asset selected. Pick one to scatter."}
    onchoose={(asset) => chooseFromPrompt(asset, prompt)}
    onclose={() => (pickPrompt = null)}
  />
{/if}

{#if exporting && mapCanvas}
  <ExportDialog {editor} renderTile={mapCanvas.renderMapTile} onclose={() => (exporting = false)} />
{/if}

<Palette {editor} {scopes} onlayer={activateLayer} onpick={pick} />
<TraitsDialog {editor} />

{#if creatingMap}
  <NewMapDialog oncreate={createNewMap} oncancel={() => (creatingMap = false)} />
{/if}
{#if editingKeys}
  <KeybindingsDialog onclose={() => (editingKeys = false)} />
{/if}
{#if managingLibrary}
  <LibraryDialog onclose={() => (managingLibrary = false)} onresize={resizePick} />
{/if}

<style>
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
    overflow-y: auto;
    background: var(--bg-panel);
    border-left: 1px solid var(--divider);
  }

  .workspace {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .viewport {
    position: relative;
    flex: 1;
    min-height: 0;
  }
</style>
