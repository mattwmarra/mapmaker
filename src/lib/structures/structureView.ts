import { Container, FillPattern, Graphics, Matrix, Sprite, type Texture } from "pixi.js";
import { fillShape } from "$lib/canvas/patternFill";
import { ItemViews } from "$lib/canvas/itemViews";
import type { TextureLoads } from "$lib/canvas/textureLoads";
import type { Look, Structure, StructureDoor, StructureLayer, StructureWindow } from "$lib/map/document";
import { dashes, type Segment } from "$lib/walls/walls";
import { midpoint, wallSegments } from "./structures";

const PLAIN_WALL = 0x2b2724;
const PLAIN_WINDOW = 0xa9c3cf;
const PLAIN_DOOR = 0x8a5a33;
const SECRET_MARK = 0xd04fd0;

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

function drawWalls(walls: Segment[], texture: Texture | null, look: Look | null, cellSize: number) {
  const graphics = new Graphics();
  for (const segment of walls) {
    if (texture && look) drawWall(graphics, segment, texture, look.scale);
    else graphics.moveTo(segment.x1, segment.y1).lineTo(segment.x2, segment.y2);
  }
  return texture ? graphics : graphics.stroke({ color: PLAIN_WALL, width: cellSize / 4, cap: "square" });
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

function drawDoors(container: Container, doors: StructureDoor[], texture: Texture | null, cellSize: number) {
  if (texture) for (const opening of doors) drawOpening(container, opening, texture);
  else if (doors.length > 0) container.addChild(plainDoors(doors, cellSize));
}

// A dashed box around each secret door, for the GM to find it by.
function secretMarks(doors: StructureDoor[], cellSize: number) {
  const marks = new Graphics();
  for (const door of doors) {
    const scale = cellSize / 5 / Math.hypot(door.x2 - door.x1, door.y2 - door.y1);
    const [dx, dy] = [(door.y1 - door.y2) * scale, (door.x2 - door.x1) * scale];
    const sides: Segment[] = [
      { x1: door.x1 + dx, y1: door.y1 + dy, x2: door.x2 + dx, y2: door.y2 + dy },
      { x1: door.x2 + dx, y1: door.y2 + dy, x2: door.x2 - dx, y2: door.y2 - dy },
      { x1: door.x2 - dx, y1: door.y2 - dy, x2: door.x1 - dx, y2: door.y1 - dy },
      { x1: door.x1 - dx, y1: door.y1 - dy, x2: door.x1 + dx, y2: door.y1 + dy },
    ];
    for (const s of sides.flatMap((side) => dashes(side, cellSize / 10))) marks.moveTo(s.x1, s.y1).lineTo(s.x2, s.y2);
  }
  return marks.stroke({ color: SECRET_MARK, width: cellSize / 32 });
}

// Without art a window would read as a doorway too, so it gets a thin pane across the gap.
function plainWindows(windows: StructureWindow[], cellSize: number) {
  const panes = new Graphics();
  for (const pane of windows) panes.moveTo(pane.x1, pane.y1).lineTo(pane.x2, pane.y2);
  return panes.stroke({ color: PLAIN_WINDOW, width: cellSize / 12 });
}

// Draws one structure: its room floors, and apart from them its walls with door and window art over the openings, since
// the scene stands walls over whatever is laid on the floors. Secret doors are drawn twice, marked for the GM and as
// plain wall for the players, and the scene shows one or the other.
export class StructureView {
  readonly floors = new Container();
  readonly walls = new Container();
  private readonly secretDoors = new Container();
  private readonly secretWalls = new Container({ visible: false });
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
    const old = [this.floors, this.walls, this.secretDoors, this.secretWalls].flatMap((c) => c.removeChildren());
    for (const child of old) if (child !== this.secretDoors && child !== this.secretWalls) child.destroy();

    structure.rooms.forEach((room, i) => {
      const texture = floors[i];
      if (!texture || !room.floor) return;
      const graphics = new Graphics();
      fillShape(graphics, room.shape, texture, room.floor.scale);
      this.floors.addChild(graphics);
    });

    this.walls.addChild(drawWalls(wallSegments(structure), wall, structure.wall, cellSize));
    drawDoors(this.walls, structure.doors.filter((d) => !d.secret), door, cellSize);
    if (window) for (const opening of structure.windows) drawOpening(this.walls, opening, window);
    else if (structure.windows.length > 0) this.walls.addChild(plainWindows(structure.windows, cellSize));

    const secret = structure.doors.filter((d) => d.secret);
    if (secret.length > 0) {
      drawDoors(this.secretDoors, secret, door, cellSize);
      this.secretDoors.addChild(secretMarks(secret, cellSize));
      this.secretWalls.addChild(drawWalls(secret, wall, structure.wall, cellSize));
    }
    this.walls.addChild(this.secretDoors, this.secretWalls);
  }

  destroy() {
    this.floors.destroy({ children: true });
    this.walls.destroy({ children: true });
  }

  // Players see secret doors as the wall they hide in.
  showSecretDoors(shown: boolean) {
    this.secretDoors.visible = shown;
    this.secretWalls.visible = !shown;
  }
}

// Every structure layer's structures. Their walls go in a container apart from their floors, which the scene stands
// over the ground laid on top of the floors.
export class StructureViews {
  private views = new ItemViews<StructureView>();

  constructor(private loads: TextureLoads) {}

  sync(floors: Container, walls: Container, layer: StructureLayer, cellSize: number) {
    layer.structures.forEach((structure, index) => {
      const view = this.views.take(structure.id, () => new StructureView());
      if (view.drawn !== structure) this.loads.track(view.draw(structure, cellSize, this.loads.image));
      if (view.floors.parent !== floors) floors.addChild(view.floors);
      if (view.walls.parent !== walls) walls.addChild(view.walls);
      view.floors.zIndex = index;
      view.walls.zIndex = index;
    });
  }

  showSecretDoors(shown: boolean) {
    for (const view of this.views.values()) view.showSecretDoors(shown);
  }

  showFloors(shown: boolean) {
    for (const view of this.views.values()) view.floors.visible = shown;
  }

  dropUntaken() {
    this.views.dropUntaken();
  }
}
