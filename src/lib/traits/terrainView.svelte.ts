import { Graphics } from "pixi.js";
import { loadOutlines } from "$lib/lighting/outlines";
import { layerShown, type MapDocument } from "$lib/map/document";
import { terrainSquares, type TerrainSquare } from "./terrainSquares";
import { traitsOf, type Cover, type Terrain } from "./traits";

// Shared by the viewport header's toggle and the canvas.
export const terrainOverlay = $state({ shown: false });

const terrainColors: Record<Terrain, number> = { blocks: 0xd94141, difficult: 0x4fa3e0, hazard: 0xf08a24 };

// How much of the marker's circle is filled, like the share of a creature behind cover.
const coverShare: Record<Cover, number> = { half: 0.5, "three-quarters": 0.75, full: 1 };

// Tints each square by what it means in a fight, with a pie in its corner filled as far as its cover goes. Never part of
// the map image.
export class TerrainView {
  graphics = new Graphics();
  // Outlines load one draw at a time, so only the newest draw is kept.
  private latest = 0;

  async draw(map: MapDocument) {
    const draw = ++this.latest;
    const stamps = map.layers
      .flatMap((l) => (l.kind === "stamps" && layerShown(map, l) ? l.stamps : []))
      .map((stamp) => ({ stamp, traits: traitsOf(map, stamp.asset) }))
      .filter(({ traits }) => traits.terrain || traits.cover);
    const outlines = await loadOutlines(stamps.map(({ stamp }) => stamp));
    if (draw !== this.latest) return;
    const footprints = stamps.map(({ traits }, i) => ({ outline: outlines[i], terrain: traits.terrain, cover: traits.cover }));
    this.paint(terrainSquares(map, footprints), map.cellSize);
  }

  private paint(squares: TerrainSquare[], cellSize: number) {
    const g = this.graphics.clear();
    const inset = cellSize * 0.04;
    for (const { column, row, terrain } of squares) {
      if (!terrain) continue;
      g.rect(column * cellSize + inset, row * cellSize + inset, cellSize - inset * 2, cellSize - inset * 2);
      g.fill({ color: terrainColors[terrain], alpha: 0.35 });
      g.stroke({ color: terrainColors[terrain], width: 1, alpha: 0.9, pixelLine: true });
    }
    const radius = cellSize * 0.14;
    for (const { column, row, cover } of squares) {
      if (!cover) continue;
      const x = column * cellSize + radius * 1.6;
      const y = row * cellSize + radius * 1.6;
      g.circle(x, y, radius).fill({ color: 0x1b1d22, alpha: 0.7 });
      const end = -Math.PI / 2 + coverShare[cover] * Math.PI * 2;
      g.moveTo(x, y).arc(x, y, radius, -Math.PI / 2, end).closePath().fill({ color: 0xffffff, alpha: 0.9 });
    }
  }
}
