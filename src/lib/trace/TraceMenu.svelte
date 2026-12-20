<script lang="ts">
  import type { Editor } from "$lib/map/editor";
  import { message, open as openDialog } from "$lib/ui/dialogs";
  import NumberField from "$lib/ui/NumberField.svelte";
  import { fitToMap, setTrace, type Trace } from "./trace";
  import { traceStatus, type TraceTool } from "./traceStatus.svelte";
  import { traceTexture } from "./traceView";

  let { editor }: { editor: Editor } = $props();

  let open = $state(false);
  let root: HTMLElement;

  const trace = $derived($editor.map.trace);
  const fileName = (path: string) => path.split(/[\\/]/).pop();
  const degrees = (radians: number) => Math.round((radians * 180) / Math.PI);
  const radians = (degrees: number) => (degrees * Math.PI) / 180;

  function preview(changes: Partial<Trace>) {
    if (trace) editor.preview(setTrace({ ...trace, ...changes }));
  }

  function commit(changes: Partial<Trace>) {
    preview(changes);
    editor.commitPreview();
  }

  async function chooseImage() {
    const path = await openDialog({ filters: [{ name: "Image", extensions: ["png", "jpg", "jpeg", "webp"] }] });
    if (!path) return;
    try {
      const image = await traceTexture(path);
      const placed = fitToMap(editor.map, image, 0);
      editor.run(setTrace({ path, ...placed, rotation: 0, opacity: 0.5, visible: true, locked: false }));
    } catch (error) {
      await message(String(error), { title: "Could not open image", kind: "error" });
    }
  }

  async function fit(current: Trace) {
    const image = await traceTexture(current.path);
    editor.run(setTrace({ ...current, ...fitToMap(editor.map, image, current.rotation) }));
  }

  function lock(locked: boolean) {
    if (locked) traceStatus.tool = null;
    commit({ locked });
  }

  function remove() {
    traceStatus.tool = null;
    editor.run(setTrace(null));
  }

  function toggleTool(tool: TraceTool) {
    traceStatus.tool = traceStatus.tool === tool ? null : tool;
  }

  // Lining the image up means clicking the canvas, so the popup stays open meanwhile to show the values change.
  function onWindowPointerDown(event: PointerEvent) {
    if (open && !traceStatus.tool && !root.contains(event.target as Node)) open = false;
  }

  function onWindowKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    open = false;
    traceStatus.tool = null;
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} onkeydown={onWindowKeyDown} />

<div class="trace-menu" bind:this={root}>
  <button
    class="trigger"
    class:open
    class:on={traceStatus.tool !== null}
    onclick={() => (open = !open)}
    title="Trace image"
    aria-expanded={open}
  >
    <svg viewBox="0 0 16 16">
      <rect x="2" y="3" width="12" height="10" rx="1" />
      <path d="M2 11l3.5-3.5 3 3 2-2 3.5 3.5" />
      <circle cx="10.5" cy="6" r="1" />
    </svg>
  </button>

  {#if open}
    <div class="popup" role="dialog" aria-label="Trace image">
      <h2>Trace image</h2>
      {#if trace}
        <p class="file" title={trace.path}>{fileName(trace.path)}</p>
        {#if traceStatus.missing}
          <p class="note">The image is no longer where it was. Choose it again to bring it back.</p>
        {/if}
        <label class="row">
          <input type="checkbox" checked={trace.visible} onchange={(e) => commit({ visible: e.currentTarget.checked })} />
          Show
        </label>
        <div class="row">
          <span>Opacity</span>
          <NumberField
            value={Math.round(trace.opacity * 100)}
            min={0}
            max={100}
            oninput={(v) => preview({ opacity: v / 100 })}
            onchange={(v) => commit({ opacity: v / 100 })}
          />
          <span class="unit">%</span>
        </div>
        <div class="row">
          <span>Scale</span>
          <NumberField
            value={Math.round(trace.scale * 100)}
            logarithmic
            min={1}
            max={5000}
            oninput={(v) => preview({ scale: v / 100 })}
            onchange={(v) => commit({ scale: v / 100 })}
          />
          <span class="unit">%</span>
        </div>
        <div class="row">
          <span>Rotation</span>
          <NumberField
            value={degrees(trace.rotation)}
            oninput={(v) => preview({ rotation: radians(v) })}
            onchange={(v) => commit({ rotation: radians(v) })}
          />
          <span class="unit">°</span>
        </div>
        <label class="row" title="Keeps the image from being dragged out of line">
          <input type="checkbox" checked={trace.locked} onchange={(e) => lock(e.currentTarget.checked)} />
          Lock
        </label>
        {#if !trace.locked}
          <div class="buttons">
            <button
              class:active={traceStatus.tool === "align"}
              onclick={() => toggleTool("align")}
              title="Drag the image to move it, Shift-drag to scale it"
              aria-pressed={traceStatus.tool === "align"}
            >
              Align
            </button>
            <button
              class:active={traceStatus.tool === "match"}
              onclick={() => toggleTool("match")}
              title="Scale the image so the squares of its own grid match the map's"
              aria-pressed={traceStatus.tool === "match"}
            >
              Match grid
            </button>
            <button onclick={() => fit(trace)} disabled={traceStatus.missing}>Fit to map</button>
          </div>
          {#if traceStatus.tool === "align"}
            <p class="hint">Drag the image to move it, Shift-drag to scale it.</p>
          {:else if traceStatus.tool === "match"}
            <p class="hint">Click two corners of one square on the image's grid, side by side.</p>
          {/if}
        {/if}
        <div class="buttons">
          <button onclick={chooseImage}>Choose image…</button>
          <button onclick={remove}>Remove</button>
        </div>
      {:else}
        <p class="hint">Lay a sketch or a published map under the layers to build over. It never shows in an export.</p>
        <div class="buttons">
          <button onclick={chooseImage}>Choose image…</button>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .trace-menu {
    position: relative;
    border-radius: 3px;
    color: var(--text);
    font-size: 12px;
  }

  button {
    background: none;
    border: none;
    color: inherit;
    font: inherit;
  }

  .trigger {
    display: grid;
    place-items: center;
    width: 30px;
    height: 28px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  .trigger:hover,
  .trigger.open {
    border-color: var(--accent);
  }

  .trigger.on {
    background: var(--bg-active);
    border-color: var(--border-active);
    color: var(--text-strong);
  }

  svg {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.3;
    stroke-linejoin: round;
  }

  h2 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    opacity: 0.7;
  }

  .popup {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 250px;
    padding: 10px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .row > span:first-child {
    flex: 1;
  }

  .unit {
    width: 14px;
    opacity: 0.6;
  }

  .file {
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .note {
    margin: 0;
    color: #f2b04b;
    font-size: 12px;
  }

  .hint {
    margin: 0;
    font-size: 12px;
    opacity: 0.55;
  }

  .buttons {
    display: flex;
    gap: 6px;
  }

  .buttons button {
    flex: 1;
    padding: 4px 6px;
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  .buttons button.active {
    background: var(--bg-active);
    border-color: var(--border-active);
    color: var(--text-strong);
  }

  .buttons button:disabled {
    opacity: 0.4;
  }
</style>
