<script lang="ts">
  import { message, save } from "@tauri-apps/plugin-dialog";
  import { untrack } from "svelte";
  import type { MapDocument } from "$lib/map/document";
  import NumberField from "$lib/ui/NumberField.svelte";
  import { exportMap, exportSize, type ExportFormat, type RenderTile } from "./exportMap";
  import { exportNotes } from "./exportNotes";

  interface Props {
    map: MapDocument;
    renderTile: RenderTile;
    onclose: () => void;
  }

  let { map, renderTile, onclose }: Props = $props();

  const formats: { id: ExportFormat; label: string; extension: string }[] = [
    { id: "png", label: "PNG", extension: "png" },
    { id: "jpeg", label: "JPEG", extension: "jpg" },
    { id: "webp", label: "WEBP (lossless)", extension: "webp" },
    { id: "uvtt", label: "UniversalVTT", extension: "dd2vtt" },
  ];
  // The largest side a WEBP image can have.
  const WEBP_LIMIT = 16383;

  let format = $state<ExportFormat>("png");
  // Starts at the map's own detail; the dialog closes before the map can change.
  let pixelsPerSquare = $state(untrack(() => map.cellSize));
  let quality = $state(90);
  let grid = $state(false);
  let bakeLighting = $state(true);
  let includeLights = $state(true);
  let progress = $state<string | null>(null);

  const size = $derived(exportSize(map, pixelsPerSquare));
  const tooLarge = $derived(format === "webp" && Math.max(size.width, size.height) > WEBP_LIMIT);
  const settings = $derived({ format, pixelsPerSquare, quality, grid, bakeLighting, includeLights });
  const notes = $derived(exportNotes(map, settings));

  async function start(event: SubmitEvent) {
    event.preventDefault();
    const { label, extension } = formats.find((f) => f.id === format)!;
    const path = await save({ filters: [{ name: label, extensions: [extension] }], defaultPath: `${map.name}.${extension}` });
    if (!path) return;
    progress = "Rendering…";
    try {
      await exportMap(map, settings, path, renderTile, (done, total) => {
        progress = done < total ? `Rendering ${done + 1} of ${total}…` : "Saving…";
      });
      onclose();
    } catch (error) {
      progress = null;
      await message(String(error), { title: "Could not export map", kind: "error" });
    }
  }
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && !progress && onclose()} />

<div class="backdrop" role="presentation" onpointerdown={(e) => e.target === e.currentTarget && !progress && onclose()}>
  <form class="dialog" onsubmit={start}>
    <h2>Export map</h2>
    <label class="row">
      <span>Format</span>
      <select bind:value={format} disabled={progress !== null}>
        {#each formats as f (f.id)}
          <option value={f.id}>{f.label}</option>
        {/each}
      </select>
    </label>
    <div class="row" title="Virtual tabletops usually expect 70 to 140">
      <span>Pixels per square</span>
      <NumberField value={pixelsPerSquare} logarithmic min={16} max={1024} onchange={(v) => (pixelsPerSquare = v)} />
    </div>
    {#if format === "jpeg"}
      <div class="row">
        <span>Quality</span>
        <NumberField value={quality} min={1} max={100} onchange={(v) => (quality = v)} />
      </div>
    {/if}
    <label class="row" title="Virtual tabletops draw their own grid, so it is usually left out">
      <span>Include grid</span>
      <input type="checkbox" bind:checked={grid} disabled={progress !== null} />
    </label>
    <label class="row" title="Leave it out for a virtual tabletop that does its own lighting">
      <span>Bake lighting into image</span>
      <input type="checkbox" bind:checked={bakeLighting} disabled={progress !== null} />
    </label>
    {#if format === "uvtt"}
      <label class="row" title="Lets a virtual tabletop with dynamic lighting cast the lights itself">
        <span>Include lights in file</span>
        <input type="checkbox" bind:checked={includeLights} disabled={progress !== null} />
      </label>
    {/if}
    {#if notes.length > 0}
      <ul class="notes">
        {#each notes as note (note)}
          <li>{note}</li>
        {/each}
      </ul>
    {/if}
    <p class="hint">
      {#if tooLarge}
        WEBP images can be at most {WEBP_LIMIT} px on a side
      {:else}
        {size.width} × {size.height} px
      {/if}
    </p>
    <div class="actions">
      {#if progress}
        <span class="progress">{progress}</span>
      {:else}
        <button type="button" onclick={onclose}>Cancel</button>
        <button type="submit" class="primary" disabled={tooLarge}>Export…</button>
      {/if}
    </div>
  </form>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: grid;
    place-items: center;
    background: rgb(0 0 0 / 0.5);
  }

  .dialog {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 320px;
    padding: 16px;
    background: #24272e;
    border: 1px solid #3a3e47;
    border-radius: 8px;
    box-shadow: 0 16px 48px rgb(0 0 0 / 0.5);
    color: #d6d8dc;
    font-size: 13px;
  }

  h2 {
    margin: 0 0 4px;
    font-size: 15px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .row span {
    flex: 1;
  }

  select {
    width: 160px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
  }

  .notes {
    margin: 4px 0 0;
    padding: 6px 8px 6px 22px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
    color: #e0c48c;
  }

  .hint {
    margin: 0;
    opacity: 0.6;
    text-align: right;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 6px;
    min-height: 28px;
    margin-top: 4px;
  }

  .progress {
    opacity: 0.8;
  }

  button {
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
    color: inherit;
    font: inherit;
    padding: 5px 14px;
  }

  .primary {
    background: #d9a441;
    border-color: #d9a441;
    color: #1b1d22;
  }

  .primary:disabled {
    opacity: 0.5;
  }
</style>
