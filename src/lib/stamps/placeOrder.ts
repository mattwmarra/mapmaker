import { drawAsset, type Pick, type PickedAsset } from "$lib/assets/pick";

type Listener = () => void;

// Enough to find a stamp liked a while back without the list growing for the whole session.
const KEPT = 50;

const pickKey = (pick: Pick) => `${pick.groupId}:${pick.assets.map((a) => a.path).join("|")}`;

// The assets a group has drawn for the stamp tool, in order, so a liked one can be found again and a disliked one
// passed over. Lives outside the tool, like Orientation, since the tool is made again whenever a setting changes. Plain
// rather than reactive, because the page makes the tool inside a $derived, where state can't be written.
export class PlaceOrder {
  drawn: PickedAsset[] = [];
  at = 0;
  private key = "";
  private listeners = new Set<Listener>();

  // Reads the page's pick, so picking other assets starts a new order and picking the same ones carries on.
  constructor(private pick: () => Pick | null) {}

  get current() {
    this.follow();
    return this.drawn[this.at];
  }

  get varied() {
    return (this.pick()?.assets.length ?? 0) > 1;
  }

  back() {
    this.follow();
    if (this.at === 0) return;
    this.at--;
    this.notify();
  }

  // Steps forward through what was passed over before drawing anything new.
  forward() {
    this.follow();
    if (this.at < this.drawn.length - 1) this.at++;
    else this.draw();
    this.notify();
  }

  // The stamp just placed is always one step back, even when it came from further back in the order.
  placed() {
    const placed = this.current;
    this.drawn = [...this.drawn.filter((_, i) => i !== this.at), placed];
    this.draw();
    this.notify();
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private follow() {
    const pick = this.pick();
    if (!pick || pickKey(pick) === this.key) return;
    this.key = pickKey(pick);
    this.drawn = [];
    this.draw();
    this.notify();
  }

  private draw() {
    this.drawn = [...this.drawn, drawAsset(this.pick()!)].slice(-KEPT);
    this.at = this.drawn.length - 1;
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }
}
