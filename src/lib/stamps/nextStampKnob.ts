import { Graphics, Sprite, type Texture } from "pixi.js";
import { createLabel, showLabel } from "$lib/canvas/label";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import { ACCENT, boundsOf, drawGizmo, gripAt } from "$lib/edit/gizmo";
import { QUARTER_TURN, snapAngle } from "$lib/edit/transform";
import type { Orientation } from "./orientation";

// Where the stamp tool last showed the next stamp, and at what size.
export interface ShownStamp {
  texture: Texture;
  at: Point;
  scale: number;
}

const angle = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);

// Ctrl lends Place mode the Edit tool, which would otherwise hide the next stamp. It stays where it was shown, with the
// knob that turns a selection, so it can be turned by hand before it is placed.
export function withNextStampKnob(edit: CanvasTool, shown: ShownStamp, orientation: Orientation): CanvasTool {
  const ghost = new Sprite({ texture: shown.texture, anchor: 0.5, alpha: 0.6 });
  const gizmo = new Graphics();
  const label = createLabel();
  let context: CanvasContext;
  let turning: { startAngle: number; from: number } | null = null;
  const px = () => 1 / context.zoom();

  function corners() {
    const halfWidth = (shown.texture.width * shown.scale) / 2;
    const halfHeight = (shown.texture.height * shown.scale) / 2;
    const cos = Math.cos(orientation.rotation);
    const sin = Math.sin(orientation.rotation);
    return [
      { x: -halfWidth, y: -halfHeight },
      { x: halfWidth, y: -halfHeight },
      { x: halfWidth, y: halfHeight },
      { x: -halfWidth, y: halfHeight },
    ].map((p) => ({ x: shown.at.x + p.x * cos - p.y * sin, y: shown.at.y + p.x * sin + p.y * cos }));
  }

  const onKnob = (point: Point) => gripAt(boundsOf(corners()), point, px(), [], true) === "rotate";

  function draw() {
    ghost.position.set(shown.at.x, shown.at.y);
    ghost.rotation = orientation.rotation;
    ghost.scale.set(orientation.flipX ? -shown.scale : shown.scale, shown.scale);
    const outline = corners();
    gizmo.clear();
    gizmo.poly(outline).stroke({ color: ACCENT, width: 1, pixelLine: true });
    drawGizmo(gizmo, boundsOf(outline), px(), [], true);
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
      if (!onKnob(point)) return edit.down(point, event);
      turning = { startAngle: angle(shown.at, point), from: orientation.rotation };
      context.setCursor("grabbing");
    },
    move(point, event) {
      if (!turning) {
        edit.move(point, event);
        if (!onKnob(point)) return;
        context.setCursor("grab");
        showLabel(label, "Shift: 15° steps   Alt: 90°", point, context.zoom());
        return;
      }
      // The same steps as turning a selection with its knob.
      const free = angle(shown.at, point) - turning.startAngle;
      const turn = event.altKey ? snapAngle(free, QUARTER_TURN) : event.shiftKey ? snapAngle(free) : free;
      orientation.turnTo(turning.from + turn);
      showLabel(label, `${Math.round((orientation.rotation * 180) / Math.PI)}°`, point, context.zoom());
      draw();
    },
    up() {
      if (!turning) return edit.up();
      turning = null;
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
