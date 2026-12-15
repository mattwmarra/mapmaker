<script lang="ts">
  import CheckMapNote from "$lib/analysis/CheckMapNote.svelte";
  import { message, save } from "$lib/ui/dialogs";
  import { onMount } from "svelte";
  import type { MapDocument } from "$lib/map/document";
  import PrintOptions from "$lib/print/PrintOptions.svelte";
  import { printMap } from "$lib/print/printMap";
  import NumberField from "$lib/ui/NumberField.svelte";
  import {
    defaultExportSettings,
    exportMap,
    exportSize,
    loadExportSettings,
    saveExportSettings,
    type ExportFormat,
    type RenderTile,
  } from "./exportMap";
  import { exportAnimation, fittingPixelsPerSquare, frameCount } from "./animatedExport";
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
    { id: "foundry", label: "Foundry VTT scene", extension: "zip" },
    { id: "webm", label: "Animated WebM", extension: "webm" },
    { id: "pdf", label: "Print (PDF)", extension: "pdf" },
  ];
  const FRAME_RATES = [15, 24, 30];
  // The largest side a WEBP image or a WebM video's VP8 frames can have.
  const WEBP_LIMIT = 16383;

  let settings = $state(defaultExportSettings());
  let progress = $state<string | null>(null);
  // Only an animation can be cancelled, since it takes minutes where an image takes seconds.
  let cancel = $state<AbortController | null>(null);

  const size = $derived(exportSize(map, settings.pixelsPerSquare));
  const animated = $derived(settings.format === "webm");
  const printing = $derived(settings.format === "pdf");
  const tooLarge = $derived(
    (settings.format === "webp" || settings.format === "foundry" || animated) && Math.max(size.width, size.height) > WEBP_LIMIT,
  );
  const notes = $derived(exportNotes(map, settings));
  const hasGmOnly = $derived(map.layers.some((l) => l.kind === "labels" && l.gmOnly));

  // A video starts at a size that plays smoothly; a larger one can still be chosen, with a warning.
  function chooseFormat(format: ExportFormat) {
    settings.format = format;
    if (format === "webm") settings.pixelsPerSquare = Math.min(settings.pixelsPerSquare, fittingPixelsPerSquare(map));
  }

  // Each export starts from the choices of the last one, in this session or an earlier one.
  onMount(() => {
    loadExportSettings().then((last) => {
      if (last) settings = last;
    });
  });

  async function start(event: SubmitEvent) {
    event.preventDefault();
    const { label, extension } = formats.find((f) => f.id === settings.format)!;
    const path = await save({ filters: [{ name: label, extensions: [extension] }], defaultPath: `${map.name}.${extension}` });
    if (!path) return;
    const chosen = $state.snapshot(settings);
    saveExportSettings(chosen).catch((e) => message(String(e), { title: "Could not save export settings", kind: "error" }));
    progress = "Rendering…";
    const unit = animated ? "frame " : "";
    const onprogress = (done: number, total: number) => {
      progress = done < total ? `Rendering ${unit}${done + 1} of ${total}…` : "Saving…";
    };
    try {
      if (animated) {
        cancel = new AbortController();
        await exportAnimation(map, chosen, path, renderTile, onprogress, cancel.signal);
        if (cancel.signal.aborted) {
          progress = null;
          cancel = null;
          return;
        }
      } else if (printing) {
        await printMap(map, chosen, path, renderTile, onprogress);
      } else {
        await exportMap(map, chosen, path, renderTile, onprogress);
      }
      onclose();
    } catch (error) {
      progress = null;
      cancel = null;
      await message(String(error), { title: "Could not export map", kind: "error" });
    }
  }

  function stop() {
    cancel?.abort();
    progress = "Cancelling…";
  }
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && !progress && onclose()} />

<div class="backdrop" role="dialog" aria-modal="true" aria-label="Export map" tabindex="-1" onpointerdown={(e) => e.target === e.currentTarget && !progress && onclose()}>
  <form class="dialog" onsubmit={start}>
    <h2>Export map</h2>
    <label class="row">
      <span>Format</span>
      <select
        value={settings.format}
        disabled={progress !== null}
        onchange={(e) => chooseFormat(e.currentTarget.value as ExportFormat)}
      >
        {#each formats as f (f.id)}
          <option value={f.id}>{f.label}</option>
        {/each}
      </select>
    </label>
    {#if printing}
      <PrintOptions bind:settings disabled={progress !== null} />
    {:else}
      <div class="row" title="Virtual tabletops usually expect 70 to 140">
        <span>Pixels per square</span>
        <NumberField
          value={settings.pixelsPerSquare}
          logarithmic
          min={16}
          max={1024}
          onchange={(v) => (settings.pixelsPerSquare = v)}
        />
      </div>
    {/if}
    {#if settings.format === "jpeg"}
      <div class="row">
        <span>Quality</span>
        <NumberField value={settings.quality} min={1} max={100} onchange={(v) => (settings.quality = v)} />
      </div>
    {/if}
    <label class="row" title="Virtual tabletops draw their own grid, so it is usually left out">
      <span>Include grid</span>
      <input type="checkbox" bind:checked={settings.grid} disabled={progress !== null} />
    </label>
    {#if animated}
      <div class="row" title="Every light's flicker and pulse repeats this often, so the video loops without a jump">
        <span>Loop length (seconds)</span>
        <NumberField value={settings.loopSeconds} min={2} max={10} onchange={(v) => (settings.loopSeconds = v)} />
      </div>
      <label class="row">
        <span>Frame rate</span>
        <select bind:value={settings.fps} disabled={progress !== null}>
          {#each FRAME_RATES as fps (fps)}
            <option value={fps}>{fps} fps</option>
          {/each}
        </select>
      </label>
    {:else}
      <label class="row" title="Leave it out for a virtual tabletop that does its own lighting">
        <span>Bake lighting into image</span>
        <input type="checkbox" bind:checked={settings.bakeLighting} disabled={progress !== null} />
      </label>
    {/if}
    {#if settings.format === "uvtt" || settings.format === "foundry"}
      <label class="row" title="Lets a virtual tabletop with dynamic lighting cast the lights itself">
        <span>Include lights in file</span>
        <input type="checkbox" bind:checked={settings.includeLights} disabled={progress !== null} />
      </label>
    {/if}
    {#if hasGmOnly}
      <label class="row" title="GM-only layers hold notes for the game master, so they are usually left out">
        <span>Include GM-only layers</span>
        <input type="checkbox" bind:checked={settings.gmOnlyLayers} disabled={progress !== null} />
      </label>
    {/if}
    {#if notes.length > 0}
      <ul class="notes">
        {#each notes as note (note)}
          <li>{note}</li>
        {/each}
      </ul>
    {/if}
    <CheckMapNote {map} onreview={onclose} />
    <p class="hint">
      {#if tooLarge}
        {animated ? "WebM videos" : "WEBP images"} can be at most {WEBP_LIMIT} px on a side
      {:else if animated}
        {size.width} × {size.height} px, {frameCount(settings)} frames
      {:else if printing}
        Print at 100% (actual size), not "fit to page"
      {:else}
        {size.width} × {size.height} px
      {/if}
    </p>
    <div class="actions">
      {#if progress}
        <span class="progress">{progress}</span>
        {#if cancel}
          <button type="button" onclick={stop}>Cancel</button>
        {/if}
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
