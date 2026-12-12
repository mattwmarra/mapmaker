<script lang="ts">
  import { Application, Container, Graphics } from "pixi.js";
  import type { Editor } from "$lib/map/editor";
  import type { MapDocument } from "$lib/map/document";
  import { onMount } from "svelte";
  import { fitToScreen, zoomAt, type Viewport } from "./viewport";

  let { editor }: { editor: Editor } = $props();

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;

  onMount(() => {
    const app = new Application();
    const world = new Container();
    const background = new Graphics();
    let shownMap: MapDocument | null = null;
    let view: Viewport = { x: 0, y: 0, zoom: 1 };
    let panFrom: { x: number; y: number } | null = null;
    let spaceHeld = false;
    let destroyed = false;
    let unsubscribe = () => {};

    function applyView() {
      world.position.set(view.x, view.y);
      world.scale.set(view.zoom);
    }

    function drawMap() {
      const { map } = editor;
      background.clear().rect(0, 0, map.width, map.height).fill(map.background);
      // A different map object means a file was opened, so frame the new map.
      if (map !== shownMap) {
        shownMap = map;
        view = fitToScreen(map.width, map.height, host.clientWidth, host.clientHeight);
        applyView();
      }
    }

    function onWheel(event: WheelEvent) {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0015);
      view = zoomAt(view, { x: event.offsetX, y: event.offsetY }, factor);
      applyView();
    }

    function onPointerDown(event: PointerEvent) {
      const isPan = event.button === 1 || (event.button === 0 && spaceHeld);
      if (!isPan) return;
      panFrom = { x: event.clientX, y: event.clientY };
      host.setPointerCapture(event.pointerId);
    }

    function onPointerMove(event: PointerEvent) {
      if (!panFrom) return;
      view = { ...view, x: view.x + event.clientX - panFrom.x, y: view.y + event.clientY - panFrom.y };
      panFrom = { x: event.clientX, y: event.clientY };
      applyView();
    }

    function onPointerUp(event: PointerEvent) {
      panFrom = null;
      host.releasePointerCapture(event.pointerId);
    }

    function onKey(event: KeyboardEvent) {
      if (event.code === "Space") spaceHeld = event.type === "keydown";
    }

    // init is async, so the component can unmount before it resolves.
    app.init({ canvas, resizeTo: host, background: "#1b1d22", antialias: true, preference: "webgl" }).then(() => {
      if (destroyed) {
        app.destroy();
        return;
      }
      world.addChild(background);
      app.stage.addChild(world);
      unsubscribe = editor.subscribe(drawMap);
    });

    host.addEventListener("wheel", onWheel, { passive: false });
    host.addEventListener("pointerdown", onPointerDown);
    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerup", onPointerUp);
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
