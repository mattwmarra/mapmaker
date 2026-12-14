import { Container, FillPattern, Graphics, Matrix, Sprite, type Texture } from "pixi.js";
import { fillShape } from "$lib/canvas/patternFill";
import type { Look, Structure, StructureDoor, StructureWindow } from "$lib/map/document";
import type { Segment } from "$lib/walls/walls";
import { midpoint, wallSegments } from "./structures";

const PLAIN_WALL = 0x2b2724;
const PLAIN_WINDOW = 0xa9c3cf;
const PLAIN_DOOR = 0x8a5a33;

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

// Without art a door would read as a gap in the wall, so it gets a plain leaf: across the opening while closed, and
// swung square to the wall from its first end while open.
function plainDoors(doors: StructureDoor[], cellSize: number) {
  const leaves = new Graphics();
  for (const door of doors) {
    const swung = { x: door.x1 - (door.y2 - door.y1), y: door.y1 + (door.x2 - door.x1) };
    const to = door.open ? swung : { x: door.x2, y: door.y2 };
    leaves.moveTo(door.x1, door.y1).lineTo(to.x, to.y);
  }
  return leaves.stroke({ color: PLAIN_DOOR, width: cellSize / 8 });
}

// Without art a window would read as a doorway too, so it gets a thin pane across the gap.
function plainWindows(windows: StructureWindow[], cellSize: number) {
  const panes = new Graphics();
  for (const pane of windows) panes.moveTo(pane.x1, pane.y1).lineTo(pane.x2, pane.y2);
  return panes.stroke({ color: PLAIN_WINDOW, width: cellSize / 12 });
}

// Draws one structure: its room floors, and apart from them its walls with door and window art over the openings, since
// the scene stands walls over whatever is laid on the floors.
export class StructureView {
  readonly floors = new Container();
  readonly walls = new Container();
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
    if (this.drawn !== structure || this.floors.destroyed) return;
    for (const child of [...this.floors.removeChildren(), ...this.walls.removeChildren()]) child.destroy();

    structure.rooms.forEach((room, i) => {
      const texture = floors[i];
      if (!texture || !room.floor) return;
      const graphics = new Graphics();
      fillShape(graphics, room.shape, texture, room.floor.scale);
      this.floors.addChild(graphics);
    });

    const walls = new Graphics();
    for (const segment of wallSegments(structure)) {
      if (wall && structure.wall) drawWall(walls, segment, wall, structure.wall.scale);
      else walls.moveTo(segment.x1, segment.y1).lineTo(segment.x2, segment.y2);
    }
    if (!wall) walls.stroke({ color: PLAIN_WALL, width: cellSize / 4, cap: "square" });
    this.walls.addChild(walls);

    if (door) for (const opening of structure.doors) drawOpening(this.walls, opening, door);
    else if (structure.doors.length > 0) this.walls.addChild(plainDoors(structure.doors, cellSize));
    if (window) for (const opening of structure.windows) drawOpening(this.walls, opening, window);
    else if (structure.windows.length > 0) this.walls.addChild(plainWindows(structure.windows, cellSize));
  }

  destroy() {
    this.floors.destroy({ children: true });
    this.walls.destroy({ children: true });
  }
}
