import { Graphics, Sprite, type Texture } from "pixi.js";
import { createLabel, showLabel } from "$lib/canvas/label";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { ACCENT, boundsOf, distance, drawGizmo, gripAt } from "$lib/edit/gizmo";
import { QUARTER_TURN, snapAngle } from "$lib/edit/transform";
import { cornerHandles } from "$lib/structures/roomHandles";
import type { Orientation } from "./orientation";

// Where the stamp tool last showed the next stamp, and its scale before the one chosen for placing.
export interface ShownStamp {
  texture: Texture;
  at: Point;
  naturalScale: number;
}

type Gesture = { kind: "turn"; startAngle: number; from: number } | { kind: "scale"; startDistance: number; from: number };

const angle = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);

// Ctrl lends Place mode the Edit tool, which would otherwise hide the next stamp. It stays where it was shown, with the
// knob and corner handles of a selection, so it can be turned and sized by hand before it is placed.
export function withNextStampGizmo(edit: CanvasTool, shown: ShownStamp, orientation: Orientation): CanvasTool {
  const ghost = new Sprite({ texture: shown.texture, anchor: 0.5, alpha: 0.6 });
  const gizmo = new Graphics();
  const label = createLabel();
  let context: CanvasContext;
  let gesture: Gesture | null = null;
  const px = () => 1 / context.zoom();
  const scale = () => shown.naturalScale * orientation.scale;

  function corners() {
    const halfWidth = (shown.texture.width * scale()) / 2;
    const halfHeight = (shown.texture.height * scale()) / 2;
    const cos = Math.cos(orientation.rotation);
    const sin = Math.sin(orientation.rotation);
    return [
      { x: -halfWidth, y: -halfHeight },
      { x: halfWidth, y: -halfHeight },
      { x: halfWidth, y: halfHeight },
      { x: -halfWidth, y: halfHeight },
    ].map((p) => ({ x: shown.at.x + p.x * cos - p.y * sin, y: shown.at.y + p.x * sin + p.y * cos }));
  }

  const gripUnder = (point: Point) => gripAt(boundsOf(corners()), point, px(), cornerHandles, true);

  function draw() {
    ghost.position.set(shown.at.x, shown.at.y);
    ghost.rotation = orientation.rotation;
    ghost.scale.set(orientation.flipX ? -scale() : scale(), scale());
    const outline = corners();
    gizmo.clear();
    gizmo.poly(outline).stroke({ color: ACCENT, width: 1, pixelLine: true });
    drawGizmo(gizmo, boundsOf(outline), px(), cornerHandles, true);
  }

  return {
    ...edit,
    attach(canvas) {
      context = canvas;
      edit.attach(canvas);
      context.overlay.addChild(ghost, gizmo, label);
      draw();
    },
    detach() {
      edit.detach();
      ghost.destroy();
      gizmo.destroy();
      label.destroy();
    },
    down(point, event) {
      const grip = gripUnder(point);
      if (!grip) return edit.down(point, event);
      gesture =
        grip === "rotate"
          ? { kind: "turn", startAngle: angle(shown.at, point), from: orientation.rotation }
          : { kind: "scale", startDistance: distance(shown.at, point), from: orientation.scale };
      if (gesture.kind === "turn") context.setCursor("grabbing");
    },
    move(point, event) {
      if (!gesture) {
        edit.move(point, event);
        const grip = gripUnder(point);
        label.visible = false;
        if (!grip) return;
        context.setCursor(grip === "rotate" ? "grab" : "nwse-resize");
        if (grip === "rotate") showLabel(label, "Shift: 15° steps   Alt: 90°", point, context.zoom());
        return;
      }
      if (gesture.kind === "scale") {
        orientation.resize((gesture.from * distance(shown.at, point)) / gesture.startDistance);
        showLabel(label, `${Math.round(orientation.scale * 100)}%`, point, context.zoom());
      } else {
        // The same steps as turning a selection with its knob.
        const free = angle(shown.at, point) - gesture.startAngle;
        const turn = event.altKey ? snapAngle(free, QUARTER_TURN) : event.shiftKey ? snapAngle(free) : free;
        orientation.turnTo(gesture.from + turn);
        showLabel(label, `${Math.round((orientation.rotation * 180) / Math.PI)}°`, point, context.zoom());
      }
      draw();
    },
    up() {
      if (!gesture) return edit.up();
      gesture = null;
      label.visible = false;
      context.setCursor("");
    },
    leave() {
      label.visible = false;
      edit.leave();
    },
    viewChanged() {
      edit.viewChanged();
      draw();
    },
  };
}
