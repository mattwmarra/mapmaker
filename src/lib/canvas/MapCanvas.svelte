<script lang="ts">
  import { Application, Assets, Container, Graphics } from "pixi.js";
  import { onMount } from "svelte";
  import type { MapDocument } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import { MapScene } from "./scene";
  import type { CanvasTool } from "./tool";
  import { fitToScreen, screenToWorld, zoomAt, type Point, type Viewport } from "./viewport";

  let { editor, tool }: { editor: Editor; tool: CanvasTool | null } = $props();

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
    let shownMap: MapDocument | null = null;
    let view: Viewport = { x: 0, y: 0, zoom: 1 };
    let panFrom: Point | null = null;
    let toolDragging = false;
    let spaceHeld = false;
    let destroyed = false;
    let unsubscribe = () => {};

    function applyView() {
      world.position.set(view.x, view.y);
      world.scale.set(view.zoom);
      zoom = view.zoom;
      if (ready) tool?.viewChanged();
    }

    function mapPoint(event: PointerEvent | WheelEvent): Point {
      const rect = host.getBoundingClientRect();
      return screenToWorld(view, { x: event.clientX - rect.left, y: event.clientY - rect.top });
    }

    function drawMap() {
      const { map } = editor;
      background.clear().rect(0, 0, map.width, map.height).fill(map.background);
      scene.sync(map);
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
    app.init({ canvas, resizeTo: host, background: "#1b1d22", antialias: true, preference: "webgl", useBackBuffer: true }).then(() => {
      if (destroyed) {
        app.destroy();
        return;
      }
      world.addChild(background, scene.root, overlay);
      app.stage.addChild(world);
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

    return () => {
      destroyed = true;
      unsubscribe();
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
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
