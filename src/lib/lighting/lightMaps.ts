import { Container, Graphics } from "pixi.js";
import type { Rect } from "$lib/edit/box";
import { ItemViews } from "$lib/canvas/itemViews";
import type { Point } from "$lib/canvas/viewport";
import type { LightingLayer, MapDocument } from "$lib/map/document";
import type { Segment } from "$lib/walls/walls";
import { lightBrightness, type LoopMoment } from "./animation";
import { LightMesh } from "./lightMesh";

// Every lighting layer's light map: its ambient color under its lights, kept by layer id, and the lights over it.
export class LightMaps {
  private meshes = new ItemViews<LightMesh>();
  private ambients = new ItemViews<Graphics>();

  sync(container: Container, layer: LightingLayer) {
    const ambient = this.ambients.take(layer.id, () => new Graphics({ zIndex: -1 }));
    if (ambient.parent !== container) container.addChild(ambient);
    layer.lights.forEach((light, index) => {
      const mesh = this.meshes.take(light.id, () => new LightMesh());
      if (mesh.mesh.parent !== container) container.addChild(mesh.mesh);
      mesh.mesh.zIndex = index;
      mesh.mesh.visible = light.on;
    });
  }

  // Refits every light map to the area, after an edit or once a stamp's image shows how far it reaches. Solids are
  // the outlines of stamps and paths that block light.
  fit(map: MapDocument, area: Rect, blockers: Segment[], solids: Point[][]) {
    for (const layer of map.layers) {
      if (layer.kind !== "lighting") continue;
      this.ambients.get(layer.id)?.clear().rect(area.x, area.y, area.width, area.height).fill(layer.ambient);
      for (const light of layer.lights) this.meshes.get(light.id)?.update(light, area, blockers, solids);
    }
  }

  // Null holds every light steady again.
  animate(map: MapDocument, moment: LoopMoment | null) {
    for (const layer of map.layers) {
      if (layer.kind !== "lighting") continue;
      for (const light of layer.lights) this.meshes.get(light.id)?.setBrightness(moment ? lightBrightness(light, moment) : 1);
    }
  }

  dropUntaken() {
    this.meshes.dropUntaken();
    this.ambients.dropUntaken();
  }
}
