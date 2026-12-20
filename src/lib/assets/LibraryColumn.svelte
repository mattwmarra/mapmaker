<script lang="ts">
  import type { Snippet } from "svelte";

  let { children, onmanage }: { children: Snippet; onmanage: () => void } = $props();

  const DEFAULT_WIDTH = 300;
  const MIN_WIDTH = 220;
  const MAX_WIDTH = 640;

  let width = $state(DEFAULT_WIDTH);
  let grabbed: { x: number; width: number } | null = null;

  function grab(event: PointerEvent & { currentTarget: HTMLDivElement }) {
    grabbed = { x: event.clientX, width };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function drag(event: PointerEvent) {
    if (!grabbed) return;
    width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, grabbed.width + event.clientX - grabbed.x));
  }
</script>

<div class="library" style:width="{width}px">
  {@render children()}
  <button class="manage" onclick={onmanage}>Manage Library…</button>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="handle"
    title="Drag to resize. Double-click to reset."
    onpointerdown={grab}
    onpointermove={drag}
    onpointerup={() => (grabbed = null)}
    ondblclick={() => (width = DEFAULT_WIDTH)}
  ></div>
</div>

<style>
  .library {
    position: relative;
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    background: var(--bg-panel);
    border-right: 1px solid var(--divider);
  }

  .manage {
    margin: 0 8px 8px;
    padding: 4px 6px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: var(--text);
  }

  .manage:hover {
    border-color: var(--border-strong);
  }

  /* Wider than the border it sits on, so it is easy to grab. */
  .handle {
    position: absolute;
    top: 0;
    right: -4px;
    bottom: 0;
    z-index: 10;
    width: 7px;
    cursor: col-resize;
  }

  .handle:hover {
    background: color-mix(in srgb, var(--accent) 40%, transparent);
  }
</style>
