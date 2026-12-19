import type { Point } from "$lib/canvas/viewport";
import { exportSize, type ExportSettings } from "$lib/export/exportMap";
import { lightsAlong, visibleLighting } from "$lib/export/universalVtt";
import { structureDoorsWithArt } from "$lib/lighting/blockers";
import { lightReach, lightStart } from "$lib/lighting/light";
import { layerShown, type Door, type LabelLayer, type Light, type MapDocument, type Shape } from "$lib/map/document";
import { pathPieces } from "$lib/paths/path";
import { structureSight } from "$lib/structures/structures";
import { wallEdges, type Segment } from "$lib/walls/walls";

// Foundry's CONST.WALL_SENSE_TYPES, which CONST.WALL_MOVEMENT_TYPES shares.
const NONE = 0;
const NORMAL = 20;
const PROXIMITY = 30;
const SOLID = { move: NORMAL, sight: NORMAL, light: NORMAL, sound: NORMAL };

// Foundry measures distance in feet, five to a square unless a scene says otherwise.
const FEET_PER_SQUARE = 5;
// How close a token or light has to be to see or shine through a window, the same as Foundry's own UniversalVTT
// importer, so a map looks the same whichever way it came in.
const WINDOW_REACH = 2 * FEET_PER_SQUARE;

// Foundry plays one animation per light, so the stronger of flicker and pulse wins. Its intensity runs from 1 to 10.
function animation({ flicker, pulse }: Light) {
  if (flicker === 0 && pulse === 0) return { type: null };
  const strength = (amount: number) => Math.max(1, Math.round(amount * 10));
  return flicker >= pulse ? { type: "torch", speed: 5, intensity: strength(flicker) } : { type: "pulse", speed: 2, intensity: strength(pulse) };
}

// The outlines of paint, paths and water that slow movement, and the holes in them.
function difficultGround(map: MapDocument) {
  const rings = (shape: Shape) =>
    shape.flatMap((polygon) => polygon.map((ring, i) => ({ points: ring.map(([x, y]) => ({ x, y })), hole: i > 0 })));
  return map.layers.flatMap((l) => {
    if (!layerShown(map, l)) return [];
    if (l.kind === "paint" && l.terrain === "difficult") return l.marks.filter((m) => m.pattern).flatMap((m) => rings(m.shape));
    if (l.kind === "paths" && l.terrain === "difficult") return l.paths.flatMap(pathPieces).map((points) => ({ points, hole: false }));
    if (l.kind === "water") return l.bodies.filter((b) => b.terrain === "difficult").flatMap((b) => rings(b.shape));
    return [];
  });
}

// The folder under Foundry's Data folder that the scene and its image go in, named after the zip so that several
// exports of one map never overwrite each other. The zip holds the same folders, so extracting it there puts the image
// where the scene looks for it.
export function sceneFolder(zipPath: string) {
  const name = zipPath.split(/[\\/]/).pop()!.replace(/\.zip$/i, "");
  return `mapmaker/${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "map"}`;
}

// A Foundry scene for the map image in the folder given. Walls, lights, notes and regions are in scene pixels, which
// with no padding are the image's own. Solids are the outlines of stamps and paths that block light, and slowing the
// outlines of stamps that slow movement.
export function foundryScene(map: MapDocument, settings: ExportSettings, folder: string, solids: Point[][], slowing: Point[][]) {
  const { scale, width, height } = exportSize(map, settings.pixelsPerSquare);
  const at = ({ x, y }: Point) => ({ x: Math.round(x * scale), y: Math.round(y * scale) });
  const feet = (pixels: number) => (pixels / map.cellSize) * FEET_PER_SQUARE;

  const wall = ({ x1, y1, x2, y2 }: Segment, senses = SOLID) => {
    const [start, end] = [at({ x: x1, y: y1 }), at({ x: x2, y: y2 })];
    return { c: [start.x, start.y, end.x, end.y], ...senses, door: 0, ds: 0 };
  };
  const door = (d: Door) => ({
    ...wall(d, { ...SOLID, light: d.blocksLight ? NORMAL : NONE }),
    door: d.secret ? 2 : 1,
    ds: d.locked ? 2 : d.open ? 1 : 0,
  });
  const structures = structureSight(map);
  const walls = [
    ...wallEdges(map.walls.filter((w) => w.blocksLight), map.doors).map((s) => wall(s)),
    ...wallEdges(map.walls.filter((w) => !w.blocksLight), map.doors).map((s) => wall(s, { ...SOLID, light: NONE })),
    ...structures.edges.map((s) => wall(s)),
    ...[...map.doors, ...structureDoorsWithArt(map)].map(door),
    ...structures.windows.map((w) => ({
      ...wall(w, { ...SOLID, sight: PROXIMITY, light: PROXIMITY }),
      threshold: { sight: WINDOW_REACH, light: WINDOW_REACH, attenuation: true },
    })),
    // A crate or a pillar hides what is behind it, but a token can still be moved past or onto it.
    ...solids
      .filter((o) => o.length >= 3)
      .flatMap((o) => o.map((p, i) => ({ x1: p.x, y1: p.y, x2: o[(i + 1) % o.length].x, y2: o[(i + 1) % o.length].y })))
      .map((s) => wall(s, { move: NONE, sight: NORMAL, light: NORMAL, sound: NONE })),
  ];

  const sceneLight = (light: Light, origin: Point, reach: number, rotation = 0, angle = 360) => ({
    ...at(origin),
    rotation,
    walls: !light.global,
    config: {
      dim: feet(reach),
      bright: feet(reach) * (1 - light.softness),
      color: light.color,
      alpha: Math.min(1, light.intensity / 2),
      angle,
      negative: light.shadow,
      animation: animation(light),
    },
  });
  // A gradient lights the whole map and an edge one side of a drawn line, which no Foundry light can do.
  const lights = (settings.includeLights ? visibleLighting(map).flatMap((l) => l.lights.filter((light) => light.on)) : []).flatMap((light) => {
    if (light.shape === "gradient" || light.shape === "edge") return [];
    if (light.shape === "line") return lightsAlong(light).map(({ at: origin, reach }) => sceneLight(light, origin, reach));
    if (light.shape === "circle") return [sceneLight(light, lightStart(light), lightReach(light))];
    // Foundry turns a cone from facing down the screen, where the map measures from facing right.
    const facing = (Math.atan2(light.y2 - light.y1, light.x2 - light.x1) * 180) / Math.PI;
    return [sceneLight(light, lightStart(light), lightReach(light), (facing + 270) % 360, light.spread)];
  });

  // A note can only be kept from players by its journal entry's permissions, and a journal's ids do not survive
  // importing, so GM-only labels follow the same choice as the image.
  const notes = map.layers
    .filter((l): l is LabelLayer => l.kind === "labels" && layerShown(map, l) && (settings.audience === "gm" || !l.gmOnly))
    .flatMap((l) => l.labels)
    .map((label) => ({
      ...at(label),
      text: label.text,
      fontSize: Math.min(128, Math.max(8, Math.round(label.size * scale))),
      textColor: label.color,
    }));

  const difficult = [...slowing.map((points) => ({ points, hole: false })), ...difficultGround(map)];
  const regions = difficult.length === 0 ? [] : [
    {
      name: "Difficult terrain",
      color: "#d9a441",
      shapes: difficult.map(({ points, hole }) => ({ type: "polygon", points: points.map(at).flatMap(({ x, y }) => [x, y]), hole })),
      behaviors: [
        {
          name: "Difficult terrain",
          type: "modifyMovementCost",
          system: { difficulties: { walk: 2, crawl: 2, climb: 2 } },
        },
      ],
    },
  ];

  return {
    name: map.name,
    width,
    height,
    padding: 0,
    backgroundColor: map.background,
    background: { src: `${folder}/map.webp` },
    grid: { type: 1, size: settings.pixelsPerSquare, distance: FEET_PER_SQUARE, units: "ft" },
    walls,
    lights,
    notes,
    regions,
  };
}
