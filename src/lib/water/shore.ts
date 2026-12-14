import type { MapDocument, Shape } from "$lib/map/document";
import { shapeBounds } from "$lib/shapes/shapes";

// Enough samples across the shallows for a smooth slope, and few enough over a sea to redraw on every brush dab.
const SAMPLES_PER_SHORE = 12;
const MAX_SAMPLES = 512;
// Stands in for infinity, which would turn the distance transform's arithmetic into NaN.
const FAR = 1e20;

// How far each sample of a grid over a body lies from its shore, in map pixels. Sample i, j sits at the center of its
// square, x + (i + 0.5) * step across and y + (j + 0.5) * step down, and the grid reaches a step past the body all
// round, so its edge is always dry.
export interface ShoreDistances {
  x: number;
  y: number;
  step: number;
  columns: number;
  rows: number;
  distances: Float32Array;
}

// Marks the row's samples that lie in the shape, even-odd over every ring so an island stays dry.
function fillRow(wet: Uint8Array, shape: Shape, row: number, grid: { x: number; y: number; step: number; columns: number }) {
  const y = grid.y + (row + 0.5) * grid.step;
  const crossings: number[] = [];
  for (const ring of shape.flat()) {
    for (let i = 1; i < ring.length; i++) {
      const [x1, y1] = ring[i - 1];
      const [x2, y2] = ring[i];
      if (y1 > y !== y2 > y) crossings.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
    }
  }
  crossings.sort((a, b) => a - b);
  const sample = (x: number) => Math.ceil((x - grid.x) / grid.step - 0.5);
  for (let c = 0; c + 1 < crossings.length; c += 2) {
    const end = sample(crossings[c + 1]);
    for (let i = sample(crossings[c]); i < end; i++) wet[row * grid.columns + i] = 1;
  }
}

// Felzenszwalb and Huttenlocher's distance transform in one dimension: the lower envelope of the parabolas rooted at
// each sample, read off at every sample. Squared distances in, squared distances out, in samples.
function transform(f: Float64Array) {
  const n = f.length;
  const roots = new Int32Array(n);
  const bounds = new Float64Array(n + 1);
  const meet = (q: number, r: number) => (f[q] + q * q - (f[r] + r * r)) / (2 * q - 2 * r);
  let k = 0;
  bounds[0] = -Infinity;
  bounds[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = meet(q, roots[k]);
    while (s <= bounds[k]) s = meet(q, roots[--k]);
    roots[++k] = q;
    bounds[k] = s;
    bounds[k + 1] = Infinity;
  }
  const out = new Float64Array(n);
  k = 0;
  for (let q = 0; q < n; q++) {
    while (bounds[k + 1] < q) k++;
    out[q] = (q - roots[k]) ** 2 + f[roots[k]];
  }
  return out;
}

// Water past the map's edge counts as water, so a sea that runs off the map stays deep there rather than growing a shore
// along the frame.
export function shoreDistances(shape: Shape, map: MapDocument, shore: number): ShoreDistances {
  const { minX, minY, maxX, maxY } = shapeBounds(shape);
  const step = Math.max(shore / SAMPLES_PER_SHORE, Math.max(maxX - minX, maxY - minY) / MAX_SAMPLES, 1);
  const grid = {
    x: minX - step,
    y: minY - step,
    step,
    columns: Math.ceil((maxX - minX) / step) + 2,
    rows: Math.ceil((maxY - minY) / step) + 2,
  };
  const { columns, rows } = grid;
  const wet = new Uint8Array(columns * rows);
  for (let j = 0; j < rows; j++) fillRow(wet, shape, j, grid);
  const offMap = (i: number, j: number) => {
    const x = grid.x + (i + 0.5) * step;
    const y = grid.y + (j + 0.5) * step;
    return x < 0 || y < 0 || x > map.width || y > map.height;
  };

  const squared = new Float64Array(columns * rows);
  for (let j = 0; j < rows; j++) {
    const row = new Float64Array(columns);
    for (let i = 0; i < columns; i++) row[i] = wet[j * columns + i] || offMap(i, j) ? FAR : 0;
    squared.set(transform(row), j * columns);
  }
  for (let i = 0; i < columns; i++) {
    const column = transform(Float64Array.from({ length: rows }, (_, j) => squared[j * columns + i]));
    column.forEach((d, j) => (squared[j * columns + i] = d));
  }

  // The shore lies somewhere between a wet sample and the dry one nearest it; halfway is the best guess the grid gives.
  const distances = Float32Array.from(squared, (d) => (d === 0 ? 0 : (Math.sqrt(d) - 0.5) * step));
  return { ...grid, distances };
}
