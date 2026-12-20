<script lang="ts">
  import { Application, Assets, Container, Graphics, Rectangle } from "pixi.js";
  import { onMount, untrack } from "svelte";
  import { actions } from "$lib/actions/actions.svelte";
  import { analysis } from "$lib/analysis/analysis.svelte";
  import { analyzeFlow } from "$lib/analysis/flow";
  import { FlowOverlay } from "$lib/analysis/flowOverlay";
  import { GridOverlay } from "$lib/grid/gridOverlay";
  import type { Rect } from "$lib/edit/box";
  import type { LoopMoment } from "$lib/lighting/animation";
  import type { MapDocument } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import { createAlignTool, createMatchGridTool } from "$lib/trace/traceTool";
  import { traceStatus } from "$lib/trace/traceStatus.svelte";
  import { TraceView } from "$lib/trace/traceView";
  import { terrainOverlay, TerrainView } from "$lib/traits/terrainView.svelte";
  import ContextMenu from "$lib/ui/ContextMenu.svelte";
  import type { MenuEntry } from "$lib/ui/menu";
  import { drawSightLines, sightLines } from "$lib/walls/sightLines.svelte";
  import { outsideMap } from "./outsideMap.svelte";
  import { MapScene } from "./scene";
  import type { CanvasTool } from "./tool";
  import { viewActions } from "./viewActions";
  import { fitToScreen, screenToWorld, zoomAt, type Point, type Viewport } from "./viewport";

  interface Props {
    editor: Editor;
    tool: CanvasTool | null;
    onthumbnails: (thumbnails: Map<string, string>) => void;
    // Plays the lights' flicker and pulse.
    animating: boolean;
  }

  let { editor, tool: modeTool, onthumbnails, animating }: Props = $props();

  const tool = $derived.by(() => {
    if (traceStatus.tool === "align") return createAlignTool(editor);
    if (traceStatus.tool === "match") return createMatchGridTool(editor);
    return modeTool;
  });

  // Picking another mode or tool means the builder is done lining up the trace image.
  $effect(() => {
    void modeTool;
    traceStatus.tool = null;
  });

  // Any length works for the preview; this one is near the export's default.
  const PREVIEW_LOOP = 4;
  const THUMBNAIL_PIXELS = 96;
  const THUMBNAIL_DELAY_MS = 300;
  const ZOOM_STEP = 1.25;
  // How soon after the window regains focus a press still counts as the click that brought it forward.
  const REFOCUS_MS = 300;
  const INPUT_EVENTS = ["pointerdown", "pointermove", "pointerup", "keydown", "keyup", "wheel", "input", "change"];

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  const overlay = new Container();
  const scene = new MapScene();
  const trace = new TraceView();
  const app = new Application();
  const world = new Container();
  const grid = new GridOverlay();
  const walls = new Graphics();
  const terrain = new TerrainView();
  const flow = new FlowOverlay();
  const background = new Graphics();
  const edge = new Graphics();
  let ready = $state(false);
  let zoom = 1;
  let menu = $state<{ x: number; y: number; entries: MenuEntry[] } | null>(null);
  // In window pixels, and turned into map pixels only when asked, so zooming or panning since does not leave it stale.
  let hover: Point | null = null;
  // Pans the view, which onMount keeps.
  let centerOn: ((point: Point) => void) | null = null;
  let toolCursor = "";
  // Space and the middle button pan whatever the tool, so their hand wins over the tool's cursor.
  let panCursor: "" | "grab" | "grabbing" = "";

  // With no tool the layer can't take the mode's work, such as a locked layer, so a click would do nothing.
  function showCursor() {
    host.style.cursor = panCursor || (tool ? toolCursor : "not-allowed");
  }

  $effect(() => {
    if (!ready) return;
    if (!tool) return showCursor();
    const active = tool;
    const setCursor = (cursor: string) => {
      toolCursor = cursor;
      showCursor();
    };
    active.attach({ overlay, scene, zoom: () => zoom, setCursor, toScreen });
    showCursor();
    return () => {
      active.detach();
      toolCursor = "";
      menu = null;
    };
  });

  $effect(() => {
    walls.visible = sightLines.shown;
    if (ready) app.render();
  });

  // The edge only draws as a white sheet while it is not masking.
  $effect(() => {
    edge.visible = !outsideMap.shown;
    scene.root.mask = outsideMap.shown ? null : edge;
    if (ready) app.render();
  });

  // The overlay is only kept up to date while it shows, so turning it on draws it afresh.
  $effect(() => {
    terrain.graphics.visible = terrainOverlay.shown;
    if (!ready) return;
    if (terrainOverlay.shown) terrain.draw(editor.map).then(() => app.render());
    else app.render();
  });

  $effect(() => {
    void analysis.flowShown;
    void analysis.focus;
    if (!ready) return;
    untrack(drawAnalysis);
    app.render();
  });

  // A clicked finding is brought to the middle of the view.
  $effect(() => {
    const at = analysis.focus;
    if (ready && at) untrack(() => centerOn?.(at));
  });

  // The flow view is worked out only while it is shown, since it takes time on every edit.
  function drawAnalysis() {
    const analyzed = analysis.flowShown ? analyzeFlow(editor.map) : null;
    analysis.flow = analyzed;
    flow.draw(analyzed, analysis.focus, editor.map.cellSize);
  }

  // Frames are otherwise drawn only on request, so the animation asks for every one while it plays.
  $effect(() => {
    if (!ready || !animating) return;
    let frame = requestAnimationFrame(function play(now) {
      scene.animateLights({ time: (now / 1000) % PREVIEW_LOOP, loop: PREVIEW_LOOP });
      app.render();
      frame = requestAnimationFrame(play);
    });
    return () => {
      cancelAnimationFrame(frame);
      scene.animateLights(null);
      app.render();
    };
  });

  // Where the pointer is over the map, in map pixels, or null when it is off the canvas.
  export function cursor(): Point | null {
    if (!hover) return null;
    const rect = host.getBoundingClientRect();
    const view = { x: world.position.x, y: world.position.y, zoom: world.scale.x };
    return screenToWorld(view, { x: hover.x - rect.left, y: hover.y - rect.top });
  }

  function toScreen(point: Point): Point {
    const rect = host.getBoundingClientRect();
    const zoom = world.scale.x;
    return { x: rect.left + world.position.x + point.x * zoom, y: rect.top + world.position.y + point.y * zoom };
  }

  // Renders part of the map, in map pixels, as an image of scale pixels per map pixel. The view, the tool overlay
  // and the trace image are set aside for the render, so the image holds only what the map itself shows. Lights hold
  // steady unless the render is a moment in an animation. Saving ink leaves out the background and floors, which then
  // print as bare paper.
  export async function renderMapTile(
    frame: Rect,
    scale: number,
    withGrid: boolean,
    withLighting: boolean,
    withGmOnly: boolean,
    inkSaver: boolean,
    moment: LoopMoment | null = null,
  ) {
    await scene.texturesLoaded();
    scene.animateLights(moment);
    const { x, y } = world.position;
    const zoom = world.scale.x;
    const gridShown = grid.mesh.visible;
    const traceShown = trace.sprite.visible;
    world.position.set(0, 0);
    world.scale.set(1);
    overlay.visible = false;
    walls.visible = false;
    terrain.graphics.visible = false;
    flow.root.visible = false;
    trace.sprite.visible = false;
    grid.mesh.visible = withGrid && gridShown;
    scene.showLighting(withLighting);
    scene.showGmOnly(withGmOnly);
    scene.showFloors(!inkSaver);
    background.visible = !inkSaver;
    const texture = app.renderer.generateTexture({
      target: world,
      frame: new Rectangle(frame.x, frame.y, frame.width, frame.height),
      resolution: scale,
    });
    world.position.set(x, y);
    world.scale.set(zoom);
    overlay.visible = true;
    walls.visible = sightLines.shown;
    terrain.graphics.visible = terrainOverlay.shown;
    flow.root.visible = true;
    grid.mesh.visible = gridShown;
    trace.sprite.visible = traceShown;
    scene.showLighting(true);
    scene.animateLights(null);
    scene.showGmOnly(true);
    scene.showFloors(true);
    background.visible = true;
    const { pixels, width } = app.renderer.extract.pixels(texture);
    texture.destroy(true);
    return { pixels: new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength), width };
  }

  onMount(() => {
    let shownMap: MapDocument | null = null;
    let view: Viewport = { x: 0, y: 0, zoom: 1 };
    let panFrom: Point | null = null;
    let brushFrom: Point | null = null;
    let toolDragging = false;
    let spaceHeld = false;
    let focusedAt = -Infinity;
    let destroyed = false;
    let unsubscribe = () => {};
    let thumbnailTimer = 0;
    let frameRequested = false;

    // Large maps cost real GPU time per frame, so a frame is drawn only when something asks for one.
    function requestFrame() {
      if (frameRequested) return;
      frameRequested = true;
      requestAnimationFrame(() => {
        frameRequested = false;
        // Input can ask for a frame before init has made the renderer.
        if (ready && !destroyed) app.render();
      });
    }

    // Waits for edits to settle, so thumbnails cost nothing during a drag or a run of placements.
    function scheduleThumbnails() {
      // Textures can finish loading after the canvas is gone.
      if (destroyed) return;
      window.clearTimeout(thumbnailTimer);
      thumbnailTimer = window.setTimeout(renderThumbnails, THUMBNAIL_DELAY_MS);
    }

    async function renderThumbnails() {
      const { map } = editor;
      const resolution = THUMBNAIL_PIXELS / Math.max(map.width, map.height);
      // Every texture is made before the first await, while the scene still matches this map.
      const textures = map.layers.map((layer) => [layer.id, scene.thumbnail(app.renderer, layer, map, resolution)] as const);
      const thumbnails: [string, string][] = [];
      for (const [id, texture] of textures) {
        if (!destroyed) thumbnails.push([id, await app.renderer.extract.base64(texture)]);
        texture.destroy(true);
      }
      if (!destroyed) onthumbnails(new Map(thumbnails));
    }

    function applyView() {
      world.position.set(view.x, view.y);
      world.scale.set(view.zoom);
      zoom = view.zoom;
      if (ready) tool?.viewChanged();
      requestFrame();
    }

    function mapPoint(event: MouseEvent): Point {
      const rect = host.getBoundingClientRect();
      return screenToWorld(view, { x: event.clientX - rect.left, y: event.clientY - rect.top });
    }

    function drawMap() {
      const { map } = editor;
      background.clear().rect(0, 0, map.width, map.height).fill(map.background);
      edge.clear().rect(0, 0, map.width, map.height).fill(0xffffff);
      trace.sync(map.trace);
      scene.sync(map);
      grid.update(map);
      drawSightLines(walls, map);
      if (terrainOverlay.shown) terrain.draw(map).then(requestFrame);
      drawAnalysis();
      scheduleThumbnails();
      requestFrame();
      // A different map object means a file was opened, so frame the new map.
      if (map !== shownMap) {
        shownMap = map;
        view = fitToScreen(map.width, map.height, host.clientWidth, host.clientHeight);
        applyView();
      }
    }

    function onWheel(event: WheelEvent) {
      event.preventDefault();
      if (tool?.wheel?.(event)) return;
      const rect = host.getBoundingClientRect();
      const factor = Math.exp(-event.deltaY * 0.0015);
      view = zoomAt(view, { x: event.clientX - rect.left, y: event.clientY - rect.top }, factor);
      applyView();
    }

    function onFocus(event: FocusEvent) {
      focusedAt = event.timeStamp;
    }

    function panning() {
      panCursor = panFrom ? "grabbing" : spaceHeld ? "grab" : "";
      showCursor();
    }

    function onPointerDown(event: PointerEvent) {
      // Clicking into the window from another app only brings it forward; it should not place, paint or select.
      if (event.timeStamp - focusedAt < REFOCUS_MS) return;
      // A button keeps focus after a click, and Space to pan would click it again, such as a layer's eye or lock.
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      const isPan = event.button === 1 || (event.button === 0 && spaceHeld);
      if (isPan) {
        panFrom = { x: event.clientX, y: event.clientY };
        host.setPointerCapture(event.pointerId);
        panning();
      } else if (event.button === 0 && tool) {
        toolDragging = true;
        host.setPointerCapture(event.pointerId);
        tool.down(mapPoint(event), event);
      } else if (event.button === 2 && event.altKey && tool?.brushDrag) {
        brushFrom = { x: event.clientX, y: event.clientY };
        host.setPointerCapture(event.pointerId);
        tool.brushDrag.begin();
      } else if (event.button === 2 && tool?.menu && !toolDragging) {
        const entries = tool.menu(mapPoint(event));
        if (entries.length > 0) menu = { x: event.clientX, y: event.clientY, entries };
      }
    }

    function onPointerMove(event: PointerEvent) {
      hover = { x: event.clientX, y: event.clientY };
      if (panFrom) {
        view = { ...view, x: view.x + event.clientX - panFrom.x, y: view.y + event.clientY - panFrom.y };
        panFrom = { x: event.clientX, y: event.clientY };
        applyView();
      }
      // The brush stays where the drag began, as in Photoshop, so the ring shows the size against what is under it.
      if (brushFrom) {
        tool?.brushDrag?.drag(event.clientX - brushFrom.x, event.clientY - brushFrom.y);
        return;
      }
      tool?.move(mapPoint(event), event);
    }

    function onPointerUp(event: PointerEvent) {
      if (toolDragging) tool?.up();
      if (brushFrom) tool?.brushDrag?.end();
      panFrom = null;
      brushFrom = null;
      toolDragging = false;
      panning();
      if (host.hasPointerCapture(event.pointerId)) host.releasePointerCapture(event.pointerId);
    }

    function zoomCentered(step: 1 | -1) {
      view = zoomAt(view, { x: host.clientWidth / 2, y: host.clientHeight / 2 }, step === 1 ? ZOOM_STEP : 1 / ZOOM_STEP);
      applyView();
    }

    function fit() {
      view = fitToScreen(editor.map.width, editor.map.height, host.clientWidth, host.clientHeight);
      applyView();
    }

    centerOn = (point) => {
      view = { ...view, x: host.clientWidth / 2 - point.x * view.zoom, y: host.clientHeight / 2 - point.y * view.zoom };
      applyView();
    };

    // Asset images come from a Tauri custom protocol, which web workers cannot be relied on to reach.
    Assets.setPreferences({ preferWorkers: false });

    // init is async, so the component can unmount before it resolves.
    // The back buffer is what overlay, darken and lighten layers blend against.
    // Input reaches tools through the DOM listeners below, so Pixi's own hit testing of every sprite is switched off.
    app.init({
      canvas,
      resizeTo: host,
      background: "#1a1a1a",
      antialias: true,
      preference: "webgl",
      useBackBuffer: true,
      autoStart: false,
      eventFeatures: { move: false, globalMove: false, click: false, wheel: false },
    }).then(() => {
      if (destroyed) {
        app.destroy();
        return;
      }
      world.addChild(background, trace.sprite, scene.root, edge, grid.mesh, terrain.graphics, walls, flow.root, overlay);
      app.stage.addChild(world);
      scene.loads.onLoad = () => {
        scheduleThumbnails();
        requestFrame();
      };
      trace.onTextureLoad = requestFrame;
      unsubscribe = editor.subscribe(drawMap);
      ready = true;
    });

    host.addEventListener("wheel", onWheel, { passive: false });
    host.addEventListener("pointerdown", onPointerDown);
    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerup", onPointerUp);
    host.addEventListener("dblclick", (event) => tool?.doubleClick?.(mapPoint(event)));
    host.addEventListener("pointerleave", () => {
      hover = null;
      tool?.leave();
    });
    window.addEventListener("focus", onFocus);
    // Pixi follows only the window's size, and the asset library beside the canvas can be dragged wider.
    const resizing = new ResizeObserver(() => {
      if (!ready) return;
      app.resize();
      requestFrame();
    });
    resizing.observe(host);
    // Tools redraw their overlays in response to input, on the canvas or in the panels, so any input asks for a frame.
    for (const type of INPUT_EVENTS) window.addEventListener(type, requestFrame, true);
    const unregister = actions.register(viewActions(zoomCentered, fit, (held) => {
      spaceHeld = held;
      panning();
    }));

    return () => {
      destroyed = true;
      window.clearTimeout(thumbnailTimer);
      unsubscribe();
      unregister();
      window.removeEventListener("focus", onFocus);
      resizing.disconnect();
      for (const type of INPUT_EVENTS) window.removeEventListener(type, requestFrame, true);
      if (app.renderer) app.destroy();
    };
  });
</script>

<div class="canvas" bind:this={host}><canvas bind:this={canvas}></canvas></div>
{#if menu}
  <ContextMenu {...menu} onclose={() => (menu = null)} />
{/if}

<style>
  .canvas {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }

  canvas {
    display: block;
  }
</style>
