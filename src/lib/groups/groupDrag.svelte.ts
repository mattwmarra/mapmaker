import type { DropPlace } from "./groups";

export interface GroupDrop {
  id: string | null;
  place: DropPlace;
}

const DRAG_THRESHOLD = 4;

// The middle of a group's row drops into it, its top and bottom edges beside it. A group's member list drops into
// that group, and the empty space below the tree moves the group to the top level.
function dropAt(x: number, y: number): GroupDrop | null {
  const under = document.elementFromPoint(x, y);
  const target = under?.closest<HTMLElement>("[data-group-id]");
  if (!target) return under?.closest("ul.groups") ? { id: null, place: "inside" } : null;
  const id = target.dataset.groupId ?? null;
  if (target.dataset.kind === "members") return { id, place: "inside" };
  const rect = target.getBoundingClientRect();
  const at = (y - rect.top) / rect.height;
  return { id, place: at < 0.25 ? "before" : at > 0.75 ? "after" : "inside" };
}

// Pointer events rather than HTML drag and drop, which Tauri's file-drop handling blocks on Windows.
export class GroupDrag {
  draggingId = $state<string | null>(null);
  drop = $state<GroupDrop | null>(null);
  // The click that ends a drag should not also open or close the dragged group.
  ended = false;
  private press: { id: string; startY: number } | null = null;

  constructor(private ondrop: (id: string, drop: GroupDrop) => void) {}

  start(event: PointerEvent, id: string) {
    this.ended = false;
    if (event.button === 0) this.press = { id, startY: event.clientY };
  }

  move(event: PointerEvent & { currentTarget: HTMLElement }) {
    if (!this.press) return;
    if (this.draggingId === null) {
      if (Math.abs(event.clientY - this.press.startY) < DRAG_THRESHOLD) return;
      // Capturing only once the drag is real keeps a plain press working as a click.
      event.currentTarget.setPointerCapture(event.pointerId);
      this.draggingId = this.press.id;
    }
    this.drop = dropAt(event.clientX, event.clientY);
  }

  end() {
    if (this.draggingId !== null) {
      this.ended = true;
      if (this.drop && this.drop.id !== this.draggingId) this.ondrop(this.draggingId, this.drop);
    }
    this.press = null;
    this.draggingId = null;
    this.drop = null;
  }
}
