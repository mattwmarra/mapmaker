export interface Range {
  min: number;
  max: number;
  step: number;
}

const PIXELS_PER_STEP = 2;

export function decimals(step: number) {
  return step.toString().split(".")[1]?.length ?? 0;
}

// Rounds to the step and trims float noise, so 0.1 + 0.2 lands on 0.3.
export function snap(value: number, { min, max, step }: Range) {
  const stepped = Math.round(value / step) * step;
  return Number(Math.min(max, Math.max(min, stepped)).toFixed(decimals(step)));
}

export function scrubbed(start: number, dragPixels: number, range: Range) {
  return snap(start + (dragPixels / PIXELS_PER_STEP) * range.step, range);
}
