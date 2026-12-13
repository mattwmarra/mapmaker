import { Container, FillPattern, Graphics, Matrix, Sprite, type Texture } from "pixi.js";
import { fillShape } from "$lib/canvas/patternFill";
import type { Look, Structure } from "$lib/map/document";
import type { Segment } from "$lib/walls/walls";
import { midpoint, wallSegments } from "./structures";

const PLAIN_WALL = 0x2b2724;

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

// Draws one structure: room floors, then walls, then door art over the openings.
export class StructureView {
  readonly container = new Container();
  drawn: Structure | null = null;

  async draw(structure: Structure, cellSize: number, load: (asset: string) => Promise<Texture>) {
    this.drawn = structure;
    const loadLook = (look: Look | null) => (look ? load(look.asset) : null);
    const [floors, wall, door] = await Promise.all([
      Promise.all(structure.rooms.map((room) => loadLook(room.floor))),
      loadLook(structure.wall),
      loadLook(structure.door),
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

    // Door art is stretched or shrunk to the opening, which was sized from the art picked when the door was placed.
    if (!door) return;
    for (const opening of structure.doors) {
      const { x, y } = midpoint(opening);
      const width = Math.hypot(opening.x2 - opening.x1, opening.y2 - opening.y1);
      const sprite = new Sprite({ texture: door, anchor: 0.5, x, y });
      sprite.rotation = Math.atan2(opening.y2 - opening.y1, opening.x2 - opening.x1);
      sprite.scale.set(width / door.width);
      this.container.addChild(sprite);
    }
  }

  destroy() {
    this.container.destroy({ children: true });
  }
}
