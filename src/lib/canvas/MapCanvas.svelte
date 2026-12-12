<script lang="ts">
  import { Application, Assets, Container, Graphics } from "pixi.js";
  import { onMount } from "svelte";
  import { GridOverlay } from "$lib/grid/gridOverlay";
  import type { MapDocument } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import { MapScene } from "./scene";
  import type { CanvasTool } from "./tool";
  import { fitToScreen, screenToWorld, zoomAt, type Point, type Viewport } from "./viewport";

  interface Props {
    editor: Editor;
    tool: CanvasTool | null;
    onthumbnails: (thumbnails: Map<string, string>) => void;
  }

  let { editor, tool, onthumbnails }: Props = $props();

  const THUMBNAIL_PIXELS = 96;
  const THUMBNAIL_DELAY_MS = 300;
  const INPUT_EVENTS = ["pointerdown", "pointermove", "pointerup", "keydown", "keyup", "wheel", "input", "change"];

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  const overlay = new Container();
  const scene = new MapScene();
  let ready = $state(false);
  let zoom = 1;

  $effect(() => {
    if (!ready || !tool) return;
    const active = tool;
    active.attach({ overlay, scene, zoom: () => zoom, setCursor: (cursor) => (host.style.cursor = cursor) });
    return () => {
      active.detach();
      host.style.cursor = "";
    };
  });

  onMount(() => {
    const app = new Application();
    const world = new Container();
    const background = new Graphics();
    const grid = new GridOverlay();
    let shownMap: MapDocument | null = null;
    let view: Viewport = { x: 0, y: 0, zoom: 1 };
    let panFrom: Point | null = null;
    let toolDragging = false;
    let spaceHeld = false;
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

    function mapPoint(event: PointerEvent | WheelEvent): Point {
      const rect = host.getBoundingClientRect();
      return screenToWorld(view, { x: event.clientX - rect.left, y: event.clientY - rect.top });
    }

    function drawMap() {
      const { map } = editor;
      background.clear().rect(0, 0, map.width, map.height).fill(map.background);
      scene.sync(map);
      grid.update(map);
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
      const rect = host.getBoundingClientRect();
      const factor = Math.exp(-event.deltaY * 0.0015);
      view = zoomAt(view, { x: event.clientX - rect.left, y: event.clientY - rect.top }, factor);
      applyView();
    }

    function onPointerDown(event: PointerEvent) {
      const isPan = event.button === 1 || (event.button === 0 && spaceHeld);
      if (isPan) {
        panFrom = { x: event.clientX, y: event.clientY };
        host.setPointerCapture(event.pointerId);
      } else if (event.button === 0 && tool) {
        toolDragging = true;
        host.setPointerCapture(event.pointerId);
        tool.down(mapPoint(event), event);
      }
    }

    function onPointerMove(event: PointerEvent) {
      if (panFrom) {
        view = { ...view, x: view.x + event.clientX - panFrom.x, y: view.y + event.clientY - panFrom.y };
        panFrom = { x: event.clientX, y: event.clientY };
        applyView();
      }
      tool?.move(mapPoint(event), event);
    }

    function onPointerUp(event: PointerEvent) {
      if (toolDragging) tool?.up();
      panFrom = null;
      toolDragging = false;
      if (host.hasPointerCapture(event.pointerId)) host.releasePointerCapture(event.pointerId);
    }

    function onKey(event: KeyboardEvent) {
      if (event.code === "Space") spaceHeld = event.type === "keydown";
    }

    // Asset images come from a Tauri custom protocol, which web workers cannot be relied on to reach.
    Assets.setPreferences({ preferWorkers: false });

    // init is async, so the component can unmount before it resolves.
    // The back buffer is what overlay, darken and lighten layers blend against.
    // Input reaches tools through the DOM listeners below, so Pixi's own hit testing of every sprite is switched off.
    app.init({
      canvas,
      resizeTo: host,
      background: "#1b1d22",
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
      world.addChild(background, scene.root, grid.mesh, overlay);
      app.stage.addChild(world);
      scene.onTextureLoad = () => {
        scheduleThumbnails();
        requestFrame();
      };
      unsubscribe = editor.subscribe(drawMap);
      ready = true;
    });

    host.addEventListener("wheel", onWheel, { passive: false });
    host.addEventListener("pointerdown", onPointerDown);
    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerup", onPointerUp);
    host.addEventListener("pointerleave", () => tool?.leave());
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    // Tools redraw their overlays in response to input, on the canvas or in the panels, so any input asks for a frame.
    for (const type of INPUT_EVENTS) window.addEventListener(type, requestFrame, true);

    return () => {
      destroyed = true;
      window.clearTimeout(thumbnailTimer);
      unsubscribe();
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      for (const type of INPUT_EVENTS) window.removeEventListener(type, requestFrame, true);
      if (app.renderer) app.destroy();
    };
  });
</script>

<div class="canvas" bind:this={host}><canvas bind:this={canvas}></canvas></div>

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
