import { AlphaFilter, Container, Graphics } from "pixi.js";
import { writable } from "svelte/store";
import type { Point } from "$lib/canvas/viewport";
import type { Light, MapDocument } from "$lib/map/document";
import { sightBlockers } from "./blockers";
import { LightMesh } from "./lightMesh";

// Shared by the light bar's toggle and the light tool.
export const visionCheck = $state({ on: false });

// While the vision key is down. A store, so the light tool redraws the moment it changes rather than on the next move.
export const visionHeld = writable(false);

// Shades what cannot be seen from a point. What can be seen is drawn as a light of endless reach cut out of a dark
// sheet, so it runs through the same shader as lights, stopped by sight walls and stamps that block light.
export class VisionView {
  readonly container = new Container({ visible: false });
  private dark = new Graphics();
  private sight = new LightMesh();
  private filter = new AlphaFilter();

  constructor() {
    // Drawn apart from the map first, so the cut-out erases only the dark sheet.
    this.container.filters = [this.filter];
    this.container.addChild(this.dark, this.sight.mesh);
  }

  // Solids are the outlines of stamps that block light.
  show(from: Point, map: MapDocument, solids: Point[][]) {
    const area = { x: 0, y: 0, width: map.width, height: map.height };
    const reach = Math.hypot(map.width, map.height);
    const sight: Light = {
      id: "vision",
      shape: "circle",
      shadow: false,
      color: "#ffffff",
      intensity: 1,
      softness: 0,
      x1: from.x,
      y1: from.y,
      x2: from.x + reach,
      y2: from.y,
      width: 0,
      spread: 0,
      points: [],
      global: false,
      flicker: 0,
      pulse: 0,
      stamp: null,
      on: true,
    };
    this.dark.clear().rect(area.x, area.y, area.width, area.height).fill({ color: 0x000000, alpha: 0.65 });
    this.sight.update(sight, area, sightBlockers(map), solids);
    this.sight.mesh.blendMode = "erase";
    this.container.visible = true;
  }

  hide() {
    this.container.visible = false;
  }

  destroy() {
    this.sight.destroy();
    this.container.destroy({ children: true });
    this.filter.destroy();
  }
}
