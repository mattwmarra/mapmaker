type Listener = (brush: Brush) => void;

const MIN_SQUARES = 0.25;
const MAX_SQUARES = 32;
const STEP = 1.25;

export function clampSize(squares: number) {
  return Math.min(MAX_SQUARES, Math.max(MIN_SQUARES, Math.round(squares / MIN_SQUARES) * MIN_SQUARES));
}

// A fixed ratio per press, like Photoshop's bracket keys, so small and large brushes both change at a usable pace.
export function steppedSize(squares: number, direction: 1 | -1) {
  const next = clampSize(direction > 0 ? squares * STEP : squares / STEP);
  return next === squares ? clampSize(squares + direction * MIN_SQUARES) : next;
}

// Sized in map squares, so a brush covers the same part of the map when the square size changes.
// Lives outside the tools, so every brush keeps the size the user last chose.
export class Brush {
  squares = 2;
  private listeners = new Set<Listener>();

  setSize(squares: number) {
    this.squares = clampSize(squares);
    this.notify();
  }

  step(direction: 1 | -1) {
    this.setSize(steppedSize(this.squares, direction));
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    listener(this);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const listener of this.listeners) listener(this);
  }
}
