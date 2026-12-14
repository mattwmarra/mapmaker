import type { Light } from "$lib/map/document";

// A time, in seconds, within an animation that starts over every loop seconds.
export interface LoopMoment {
  time: number;
  loop: number;
}

// How far each can push a light's intensity either way at full strength. Together they stay under 1, so a light never
// goes negative and turns into a shadow.
const FLICKER_DEPTH = 0.4;
const PULSE_DEPTH = 0.35;
// A flame wavers a few times a second, at several rates at once; magic breathes about once every two or three seconds.
const FLICKER_HERTZ = [2.3, 3.7, 6.1, 9.4];
const PULSE_HERTZ = 0.4;

// FNV-1a, so a light's waves come from its id and look the same in the preview and in every export.
function hash(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Mulberry32: small and fast, and plenty for picking a few phases.
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A whole number of cycles per loop, so the last frame runs straight back into the first.
function wave(hertz: number, phase: number, { time, loop }: LoopMoment) {
  const cycles = Math.max(1, Math.round(hertz * loop));
  return Math.sin(2 * Math.PI * ((cycles * time) / loop + phase));
}

// What a light's intensity is multiplied by at a moment: 1 for a steady light.
export function lightBrightness(light: Light, moment: LoopMoment) {
  const random = randomFrom(hash(light.id));
  // Rates are nudged off the base ones, so a row of torches never flickers in step.
  const nudge = () => 0.8 + 0.4 * random();
  // Faster waves are weaker, the way a flame's big slow sways carry quick small flutters on top.
  const weights = FLICKER_HERTZ.map((_, i) => 1 / (i + 1));
  const total = weights.reduce((sum, w) => sum + w, 0);
  const flicker = FLICKER_HERTZ.reduce((sum, hertz, i) => sum + weights[i] * wave(hertz * nudge(), random(), moment), 0);
  const pulse = wave(PULSE_HERTZ * nudge(), random(), moment);
  return 1 + light.flicker * FLICKER_DEPTH * (flicker / total) + light.pulse * PULSE_DEPTH * pulse;
}

export const isAnimated = (light: Light) => light.flicker > 0 || light.pulse > 0;
