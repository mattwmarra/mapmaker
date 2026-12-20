import { snapAngle } from "$lib/edit/transform";

type Listener = (orientation: Orientation) => void;

// How the next stamp is turned, flipped and sized. Lives outside the stamp tool, so it carries over to the next asset
// picked, and sizing it by hand never has to start the tool over.
export class Orientation {
  rotation = 0;
  flipX = false;
  scale = 1;
  private listeners = new Set<Listener>();

  // Snapping after every turn keeps a run of small turns on exact angles instead of drifting with rounding.
  turn(angle: number) {
    const turned = this.rotation + angle;
    this.rotation = snapAngle(Math.atan2(Math.sin(turned), Math.cos(turned)));
    this.notify();
  }

  // A turn by hand lands where it was let go, off the steps the keys and wheel keep to.
  turnTo(rotation: number) {
    this.rotation = Math.atan2(Math.sin(rotation), Math.cos(rotation));
    this.notify();
  }

  // Kept to the Scale field's range and whole percents, so the field shows exactly what the stamp lands at.
  resize(scale: number) {
    this.scale = Math.min(10, Math.max(0.05, Math.round(scale * 100) / 100));
    this.notify();
  }

  // Mirrors what the preview shows, so the turn reverses too, as it does when flipping a placed stamp.
  flip() {
    this.rotation = -this.rotation;
    this.flipX = !this.flipX;
    this.notify();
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
