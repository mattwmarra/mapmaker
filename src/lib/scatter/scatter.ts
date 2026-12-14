import type { Point } from "$lib/canvas/viewport";

export interface ScatterSettings {
  // Stamps per map square the brush passes over.
  density: number;
  // Smallest distance between stamp centers, in squares.
  spacing: number;
  // Largest turn either way, in degrees.
  rotation: number;
  // Largest change in size either way, as a fraction.
  scale: number;
  flip: boolean;
  // Largest darkening, as a fraction.
  shade: number;
  // Largest loss of opacity, as a fraction.
  fade: number;
  erase: boolean;
  // Whether the stamps scattered cast shadows from local lights.
  blocksLight: boolean;
}

export function defaultScatter(): ScatterSettings {
  return { density: 0.3, spacing: 1, rotation: 180, scale: 0.15, flip: true, shade: 0, fade: 0, erase: false, blocksLight: false };
}

// Mulberry32. The same seed gives the same numbers, so a preview changes only where a setting changes it.
export function seededRandom(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tries this many spots per stamp before deciding the area is full.
const ATTEMPTS = 12;

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// The square root spreads points evenly over the circle instead of bunching them at its center.
export function pointInCircle(center: Point, radius: number, random = Math.random): Point {
  const reach = radius * Math.sqrt(random());
  const angle = random() * Math.PI * 2;
  return { x: center.x + reach * Math.cos(angle), y: center.y + reach * Math.sin(angle) };
}

// Turns 2.3 into 2 or 3 at the right odds, so low densities still place something over a long stroke.
export function roundRandomly(value: number, random = Math.random) {
  const whole = Math.floor(value);
  return whole + (random() < value - whole ? 1 : 0);
}

// Random spots in the circle at least minDistance from each other and from the stamps already there.
export function scatterPoints(
  center: Point,
  radius: number,
  count: number,
  minDistance: number,
  existing: Point[],
  random = Math.random,
): Point[] {
  const placed: Point[] = [];
  if (minDistance <= 0) {
    for (let i = 0; i < count; i++) placed.push(pointInCircle(center, radius, random));
    return placed;
  }

  // Buckets points into cells one minDistance wide, so a spot only has to check the nine cells around it.
  const cells = new Map<string, Point[]>();
  const cellOf = (p: Point) => [Math.floor(p.x / minDistance), Math.floor(p.y / minDistance)];
  const take = (p: Point) => {
    const key = cellOf(p).join();
    const cell = cells.get(key);
    if (cell) cell.push(p);
    else cells.set(key, [p]);
  };
  const isClear = (spot: Point) => {
    const [col, row] = cellOf(spot);
    for (let c = col - 1; c <= col + 1; c++) {
      for (let r = row - 1; r <= row + 1; r++) {
        if (cells.get(`${c},${r}`)?.some((p) => distance(p, spot) < minDistance)) return false;
      }
    }
    return true;
  };

  for (const p of existing) if (distance(p, center) <= radius + minDistance) take(p);
  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const spot = pointInCircle(center, radius, random);
      if (isClear(spot)) {
        take(spot);
        placed.push(spot);
        break;
      }
    }
  }
  return placed;
}

const grayHex = (brightness: number) => {
  const channel = Math.round(brightness * 255)
    .toString(16)
    .padStart(2, "0");
  return `#${channel}${channel}${channel}`;
};

// Per-stamp variation; scale is a multiplier on the stamp's normal size.
export function variation(settings: ScatterSettings, random = Math.random) {
  const spread = (largest: number) => (random() * 2 - 1) * largest;
  return {
    rotation: (spread(settings.rotation) * Math.PI) / 180,
    scale: 1 + spread(settings.scale),
    flipX: settings.flip && random() < 0.5,
    tint: grayHex(1 - random() * settings.shade),
    opacity: 1 - random() * settings.fade,
  };
}
