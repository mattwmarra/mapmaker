import { Text } from "pixi.js";
import type { Point } from "./viewport";

// Screen pixels, like the edit handles, so a label sits the same distance from the pointer at any zoom.
const OFFSET = 14;

export function createLabel() {
  return new Text({
    text: "",
    visible: false,
    style: { fontFamily: "system-ui, sans-serif", fontSize: 12, fill: 0xffffff, stroke: { color: 0x1b1d22, width: 3 } },
  });
}

export function showLabel(label: Text, text: string, at: Point, zoom: number) {
  label.text = text;
  label.scale.set(1 / zoom);
  label.position.set(at.x + OFFSET / zoom, at.y + OFFSET / zoom);
  label.visible = true;
}
