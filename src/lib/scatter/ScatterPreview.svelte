<script lang="ts">
  import { drawAsset, type Pick } from "$lib/assets/pick";
  import type { Brush } from "$lib/brush/brush";
  import type { Editor } from "$lib/map/editor";
  import { stampScale } from "$lib/stamps/stamp";
  import { loadPreviewImage } from "./previewImages";
  import { roundRandomly, scatterPoints, seededRandom, variation, type ScatterSettings } from "./scatter";

  interface Props {
    editor: Editor;
    brush: Brush;
    pick: Pick | null;
    settings: ScatterSettings;
    placeScale: number;
    open: boolean;
    ontoggle: () => void;
  }

  let { editor, brush, pick, settings, placeScale, open, ontoggle }: Props = $props();

  const SIZE = 168;
  const MARGIN = 10;

  let canvas = $state<HTMLCanvasElement>();
  let loaded = $state.raw(new Map<string, HTMLImageElement>());
  // Every edit notifies the editor, so the preview depends on these two values instead of the whole map.
  const cellSize = $derived($editor.map.cellSize);
  const background = $derived($editor.map.background);

  $effect(() => {
    let stale = false;
    const paths = pick?.assets.map((a) => a.path) ?? [];
    Promise.allSettled(paths.map(async (path) => [path, await loadPreviewImage(path)] as const)).then((results) => {
      if (stale) return;
      loaded = new Map(results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])));
    });
    return () => {
      stale = true;
    };
  });

  // Uses the same sampling and variation as the brush, so the preview cannot drift from what a stroke places.
  $effect(() => {
    if (!canvas) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    const ratio = window.devicePixelRatio;
    canvas.width = SIZE * ratio;
    canvas.height = SIZE * ratio;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);

    const radius = $brush.squares * cellSize;
    const k = (SIZE - MARGIN * 2) / (radius * 2);
    const middle = SIZE / 2;

    g.fillStyle = background;
    g.fillRect(0, 0, SIZE, SIZE);
    const step = cellSize * k;
    if (step >= 4) {
      g.strokeStyle = "rgb(0 0 0 / 0.15)";
      g.lineWidth = 1;
      g.beginPath();
      for (let offset = (middle % step) + 0.5; offset < SIZE; offset += step) {
        g.moveTo(offset, 0);
        g.lineTo(offset, SIZE);
        g.moveTo(0, offset);
        g.lineTo(SIZE, offset);
      }
      g.stroke();
    }

    // One plain copy, so the loop below does not go through the reactive proxy for every stamp.
    const scatter = { ...settings };
    if (pick && !scatter.erase) {
      const random = seededRandom(7);
      const count = roundRandomly((scatter.density * Math.PI * radius * radius) / (cellSize * cellSize), random);
      const spots = scatterPoints({ x: 0, y: 0 }, radius, count, scatter.spacing * cellSize, [], random);
      for (const spot of spots) {
        const drawn = drawAsset(pick, random);
        const v = variation(scatter, random);
        const image = loaded.get(drawn.path);
        if (!image) continue;
        const scale = stampScale(cellSize, drawn.pixelsPerCell) * placeScale * v.scale * k;
        g.save();
        g.translate(middle + spot.x * k, middle + spot.y * k);
        g.rotate(v.rotation);
        g.scale(v.flipX ? -scale : scale, scale);
        g.globalAlpha = v.opacity;
        // Canvas filters are slow, so unshaded stamps skip it.
        if (v.tint !== "#ffffff") g.filter = `brightness(${parseInt(v.tint.slice(1, 3), 16) / 255})`;
        g.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
        g.restore();
      }
    }

    g.beginPath();
    g.arc(middle, middle, radius * k, 0, Math.PI * 2);
    g.strokeStyle = "rgb(0 0 0 / 0.6)";
    g.stroke();
  });
</script>

<!-- Sits left of the grid button, which floats in the top-right corner. -->
<div class="scatter-preview">
  <button class="toggle" class:open onclick={ontoggle} title="Scatter preview" aria-pressed={open}>
    <svg viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="6.2" />
      <circle cx="5.6" cy="6.2" r="1" />
      <circle cx="9.8" cy="5.4" r="1" />
      <circle cx="7.4" cy="10.4" r="1" />
      <circle cx="10.6" cy="9.6" r="1" />
    </svg>
  </button>
  {#if open}
    <div class="window">
      <h2>Scatter preview</h2>
      <canvas bind:this={canvas} style:width="{SIZE}px" style:height="{SIZE}px"></canvas>
      {#if settings.erase}
        <p class="hint">Erasing. Turn off Erase to preview scattering.</p>
      {:else if !pick}
        <p class="hint">Pick assets or an asset group to preview.</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .scatter-preview {
    position: absolute;
    top: 8px;
    right: 46px;
    z-index: 5;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    color: var(--text);
    font-size: 12px;
  }

  .toggle {
    display: grid;
    place-items: center;
    width: 30px;
    height: 28px;
    padding: 0;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.35);
    color: inherit;
  }

  .toggle.open {
    border-color: var(--accent);
  }

  .toggle svg {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.2;
  }

  .window {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
  }

  h2 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    opacity: 0.7;
  }

  canvas {
    display: block;
    border-radius: 3px;
  }

  .hint {
    width: 168px;
    margin: 0;
    font-size: 12px;
    opacity: 0.6;
  }
</style>
