import { Container, Graphics, Sprite, type Texture } from "pixi.js";
import { fillShape } from "$lib/canvas/patternFill";
import { ItemViews } from "$lib/canvas/itemViews";
import { miteredStrip, repeatAlong } from "$lib/canvas/strip";
import { StripMesh } from "$lib/canvas/stripMesh";
import type { Point } from "$lib/canvas/viewport";
import type { TextureLoads } from "$lib/canvas/textureLoads";
import type { Look, Structure, StructureDoor, StructureLayer, StructureWindow } from "$lib/map/document";
import { dashes, type Segment } from "$lib/walls/walls";
import { midpoint, wallSegments, wallThickness } from "./structures";
import { wallRuns, type WallRun } from "./wallRuns";

const PLAIN_WALL = 0x2b2724;
const PLAIN_WINDOW = 0xa9c3cf;
const PLAIN_DOOR = 0x8a5a33;
const SECRET_MARK = 0xd04fd0;

// Where a run's art stops. Against a wall carrying on across, it stops at that wall's face so the two join without
// overlapping. Among walls that all end at one point, it carries on to close the notch between them. Alone, at a
// doorway, it ends square at the opening's edge.
function trimmed({ line, ends }: WallRun, half: number) {
  const reach = { alone: 0, against: -half, among: half };
  const past = (end: Point, next: Point, by: number) => {
    const length = Math.hypot(end.x - next.x, end.y - next.y);
    return { x: end.x + ((end.x - next.x) / length) * by, y: end.y + ((end.y - next.y) / length) * by };
  };
  return [past(line[0], line[1], reach[ends[0]]), ...line.slice(1, -1), past(line.at(-1)!, line.at(-2)!, reach[ends[1]])];
}

// Each run of wall is one strip that turns its corners, so wall art bends round them instead of two pieces crossing.
// The art repeats along the wall, centered on the wall line, with its height as the wall's thickness.
function drawWalls(walls: Segment[], texture: Texture | null, look: Look | null, cellSize: number) {
  const runs = wallRuns(walls);
  const thickness = wallThickness(look, texture, cellSize);
  if (!texture || !look) {
    const graphics = new Graphics();
    for (const run of runs) graphics.poly(run.closed ? run.line.slice(0, -1) : trimmed(run, thickness / 2), run.closed);
    return graphics.stroke({ color: PLAIN_WALL, width: thickness, join: "miter" });
  }
  const mesh = new StripMesh();
  const strips = runs.map((run) => {
    const strip = miteredStrip(run.closed ? run.line : trimmed(run, thickness / 2), run.closed, thickness / 2);
    const repeat = repeatAlong(strip.length, texture.width * look.scale, run.closed);
    return { strip, alpha: strip.along.map(() => 1), repeat };
  });
  mesh.show(texture, strips);
  return mesh;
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
