import { Container, FillPattern, Graphics, Matrix, Sprite, type Texture } from "pixi.js";
import { fillShape } from "$lib/canvas/patternFill";
import type { Look, Structure } from "$lib/map/document";
import type { Segment } from "$lib/walls/walls";
import { midpoint, wallSegments } from "./structures";

const PLAIN_WALL = 0x2b2724;
const PLAIN_WINDOW = 0xa9c3cf;

// Wall art is a strip repeated along each wall, centered on the wall line. Each piece runs half its thickness past both
// ends, so pieces overlap at corners instead of leaving a notch.
function drawWall(graphics: Graphics, wall: Segment, texture: Texture, scale: number) {
  const thickness = texture.height * scale;
  const angle = Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1);
  const span = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1) + thickness;
  const toMap = new Matrix().translate(-thickness / 2, -thickness / 2).rotate(angle).translate(wall.x1, wall.y1);
  const corners = [
    { x: 0, y: 0 },
    { x: span, y: 0 },
    { x: span, y: thickness },
    { x: 0, y: thickness },
  ].map((p) => toMap.apply(p));
  const fill = new FillPattern(texture, "repeat");
  fill.setTransform(new Matrix().scale(scale, scale).prepend(toMap));
  graphics.poly(corners.flatMap((p) => [p.x, p.y])).fill(fill);
}

// Door and window art is stretched or shrunk to its opening, which was sized from the art picked when it was placed.
function drawOpening(container: Container, opening: Segment, texture: Texture) {
  const { x, y } = midpoint(opening);
  const width = Math.hypot(opening.x2 - opening.x1, opening.y2 - opening.y1);
  const sprite = new Sprite({ texture, anchor: 0.5, x, y });
  sprite.rotation = Math.atan2(opening.y2 - opening.y1, opening.x2 - opening.x1);
  sprite.scale.set(width / texture.width);
  container.addChild(sprite);
}

// Draws one structure: room floors, then walls, then door and window art over the openings.
export class StructureView {
  readonly container = new Container();
  drawn: Structure | null = null;

  async draw(structure: Structure, cellSize: number, load: (asset: string) => Promise<Texture>) {
    this.drawn = structure;
    const loadLook = (look: Look | null) => (look ? load(look.asset) : null);
    const [floors, wall, door, window] = await Promise.all([
      Promise.all(structure.rooms.map((room) => loadLook(room.floor))),
      loadLook(structure.wall),
      loadLook(structure.door),
      loadLook(structure.window),
    ]);
    // A later edit may have replaced the structure while its art was loading.
    if (this.drawn !== structure || this.container.destroyed) return;
    for (const child of this.container.removeChildren()) child.destroy();

    structure.rooms.forEach((room, i) => {
      const texture = floors[i];
      if (!texture || !room.floor) return;
      const graphics = new Graphics();
      fillShape(graphics, room.shape, texture, room.floor.scale);
      this.container.addChild(graphics);
    });

    const walls = new Graphics();
    for (const segment of wallSegments(structure)) {
      if (wall && structure.wall) drawWall(walls, segment, wall, structure.wall.scale);
      else walls.moveTo(segment.x1, segment.y1).lineTo(segment.x2, segment.y2);
    }
    if (!wall) walls.stroke({ color: PLAIN_WALL, width: cellSize / 4, cap: "square" });
    this.container.addChild(walls);

    if (door) for (const opening of structure.doors) drawOpening(this.container, opening, door);
    if (window) for (const opening of structure.windows) drawOpening(this.container, opening, window);
    // Without art a window would read as a doorway, so it gets a thin pane across the gap.
    if (window || structure.windows.length === 0) return;
    const panes = new Graphics();
    for (const pane of structure.windows) panes.moveTo(pane.x1, pane.y1).lineTo(pane.x2, pane.y2);
    this.container.addChild(panes.stroke({ color: PLAIN_WINDOW, width: cellSize / 12 }));
  }

  destroy() {
    this.container.destroy({ children: true });
  }
}
