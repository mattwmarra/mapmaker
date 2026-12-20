import { Sprite, Texture } from "pixi.js";
import { loadPick } from "$lib/assets/loadPick";
import type { Pick } from "$lib/assets/pick";
import { createLabel, showLabel } from "$lib/canvas/label";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { QUARTER_TURN, ROTATION_SNAP } from "$lib/edit/transform";
import { snapPoint } from "$lib/grid/snap";
import type { Editor } from "$lib/map/editor";
import { traitsOf } from "$lib/traits/traits";
import type { Segment } from "$lib/walls/walls";
import type { ShownStamp } from "./nextStampGizmo";
import type { Orientation } from "./orientation";
import type { PlaceOrder } from "./placeOrder";
import { createStamp, stampScale } from "./stamp";
import { placeStamps } from "./stampLights";
import { mountingWalls, mountNear, mountOn, slideTo, type Mount } from "./wallMount";

// What one notch of a mouse wheel scrolls. A trackpad sends many smaller steps, which add up to a notch before turning.
const NOTCH = 100;
// How much bigger a notch of Alt+scroll makes the next stamp. Ten notches come to about two and a half times.
const SCALE_STEP = 1.1;

export function createStampTool(
  editor: Editor,
  pick: Pick,
  layerId: string,
  snap: boolean,
  orientation: Orientation,
  order: PlaceOrder,
  blocksLight: boolean,
  onstop: () => void,
  onshow: (shown: ShownStamp | null) => void,
): CanvasTool {
  const preview = new Sprite({ texture: Texture.EMPTY, anchor: 0.5, alpha: 0.6, visible: false });
  const label = createLabel();
  let context: CanvasContext;
  const next = () => order.current;
  let pointer: Point | null = null;
  let free = false;
  // A group draws a new asset after each stamp, but Shift keeps one worth placing again.
  let keeping = false;
  let spin = 0;
  let stretch = 0;
  // The wall a press slides the stamp along until it is let go.
  let sliding: Segment | null = null;
  // Found again only after the map changes, rather than on every move.
  let walls: Segment[] | null = null;
  let unsubscribe = () => {};
  let unsubscribeOrder = () => {};
  let unsubscribeEditor = () => {};
  // Loads can finish after the tool is swapped out, when the preview sprite is already destroyed.
  let attached = true;
  const loaded = loadPick(pick, (path) => {
    if (attached && path === next().path) showNext();
  });

  const naturalScale = () => stampScale(editor.map.cellSize, next().pixelsPerCell);
  const scale = () => naturalScale() * orientation.scale;

  const size = () => ({ width: preview.texture.width * scale(), height: preview.texture.height * scale() });

  // Snaps the box around the turned stamp, so a long table turned a quarter lies along the grid the other way.
  function placeAt(point: Point, rotation: number) {
    if (!snap) return point;
    const { width, height } = size();
    const cos = Math.abs(Math.cos(rotation));
    const sin = Math.abs(Math.sin(rotation));
    return snapPoint(point, { width: width * cos + height * sin, height: width * sin + height * cos }, editor.map.cellSize);
  }

  // A wall-mounted stamp hangs on the nearest wall within a square. Snapping slides it along the wall in whole squares.
  // Alt places one freely, though not once a press has it sliding along a wall.
  function mountAt(point: Point): Mount | null {
    const asset = loaded.get(next().path);
    if (!asset || !traitsOf(editor.map, asset.key).wallMounted) return null;
    if (free && !sliding) return null;
    walls ??= mountingWalls(editor.map);
    const mount = sliding ? mountOn(sliding, point, size()) : mountNear(point, walls, size(), editor.map.cellSize);
    return mount && snap ? slideTo(mount, placeAt(mount, mount.rotation), size()) : mount;
  }

  function place(key: string, at: Point, rotation: number) {
    const stamp = { ...createStamp(key, at, scale()), rotation, flipX: orientation.flipX, blocksLight };
    editor.run(placeStamps(editor.map, layerId, [stamp]));
    if (keeping) showNext();
    else order.placed();
  }

  function showNext() {
    const asset = loaded.get(next().path);
    preview.texture = asset?.texture ?? Texture.EMPTY;
    preview.scale.set(orientation.flipX ? -scale() : scale(), scale());
    preview.visible = asset !== undefined && pointer !== null;
    label.visible = false;
    if (pointer) {
      const mount = mountAt(pointer);
      const at = mount ?? placeAt(pointer, orientation.rotation);
      preview.rotation = mount?.rotation ?? orientation.rotation;
      preview.position.set(at.x, at.y);
      if (!mount && (orientation.rotation !== 0 || orientation.flipX)) {
        const degrees = `${Math.round((orientation.rotation * 180) / Math.PI)}°`;
        showLabel(label, orientation.flipX ? `${degrees} flipped` : degrees, pointer, context.zoom());
      }
      // A stamp hung on a wall is turned by the wall, so there is nothing to turn by hand.
      onshow(preview.visible && !mount ? { texture: preview.texture, at, naturalScale: naturalScale() } : null);
    }
  }

  return {
    menu: () => [
      { label: "Turn", shortcutId: "stamp.turn", action: () => orientation.turn(QUARTER_TURN) },
      { label: "Flip", shortcutId: "stamp.flip", action: () => orientation.flip() },
      "separator",
      { label: "Stop Placing", shortcutId: "selection.escape", action: onstop },
    ],
    attach: (canvas) => {
      context = canvas;
      context.overlay.addChild(preview, label);
      // The arrow with a plus says a click adds a copy of what follows the pointer.
      context.setCursor("copy");
      unsubscribe = orientation.subscribe(showNext);
      unsubscribeOrder = order.subscribe(showNext);
      unsubscribeEditor = editor.subscribe(() => (walls = null));
    },
    detach: () => {
      attached = false;
      context.setCursor("");
      unsubscribe();
      unsubscribeOrder();
      unsubscribeEditor();
      preview.destroy();
      label.destroy();
    },
    move: (point, event) => {
      pointer = point;
      free = event.altKey;
      showNext();
    },
    leave: () => {
      pointer = null;
      sliding = null;
      onshow(null);
      preview.visible = false;
      label.visible = false;
    },
    // A wall-mounted stamp lands on release, so dragging along the wall first slides it into place.
    down: (point, event) => {
      const asset = loaded.get(next().path);
      if (!asset) return;
      pointer = point;
      free = event.altKey;
      keeping = event.shiftKey;
      const mount = mountAt(point);
      if (mount) sliding = mount.wall;
      else place(asset.key, placeAt(point, orientation.rotation), orientation.rotation);
    },
    up: () => {
      const asset = loaded.get(next().path);
      const mount = sliding && pointer && mountAt(pointer);
      sliding = null;
      if (asset && mount) place(asset.key, mount, mount.rotation);
    },
    // Windows sends Shift+scroll as sideways scrolling. Scrolling up grows the stamp, as it zooms in.
    wheel: (event) => {
      if (event.altKey) {
        stretch -= event.deltaY;
        const notches = Math.trunc(stretch / NOTCH);
        if (notches !== 0) {
          orientation.resize(orientation.scale * SCALE_STEP ** notches);
          stretch -= notches * NOTCH;
        }
        return true;
      }
      if (!event.shiftKey) return false;
      spin += event.deltaY || event.deltaX;
      const notches = Math.trunc(spin / NOTCH);
      if (notches !== 0) {
        orientation.turn(notches * ROTATION_SNAP);
        spin -= notches * NOTCH;
      }
      return true;
    },
    viewChanged: showNext,
  };
}
