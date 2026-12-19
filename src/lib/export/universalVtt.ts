import type { Point } from "$lib/canvas/viewport";
import { structureDoorsWithArt } from "$lib/lighting/blockers";
import { lightReach, lightStart } from "$lib/lighting/light";
import { layerShown, type Light, type LightingLayer, type MapDocument } from "$lib/map/document";
import { structureSight } from "$lib/structures/structures";
import { doorEnds, type Segment, wallEdges } from "$lib/walls/walls";
import type { ExportSettings } from "./exportMap";

export const visibleLighting = (map: MapDocument) =>
  map.layers.filter((l): l is LightingLayer => l.kind === "lighting" && layerShown(map, l));

// UniversalVTT lights are all round, so a cone shines all around its origin and a line becomes a row of lights along
// its length, one per width. A gradient lights the whole map, an edge one side of a drawn line, and a shadow darkens
// it, which no round light can do.
export function roundLights(light: Light): { at: Point; reach: number }[] {
  if (light.shadow || light.shape === "gradient" || light.shape === "edge") return [];
  return light.shape === "line" ? lightsAlong(light) : [{ at: lightStart(light), reach: lightReach(light) }];
}

export function lightsAlong(light: Light): { at: Point; reach: number }[] {
  const count = Math.max(2, Math.ceil(lightReach(light) / light.width) + 1);
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    return { at: { x: light.x1 + (light.x2 - light.x1) * t, y: light.y1 + (light.y2 - light.y1) * t }, reach: light.width };
  });
}

// ARGB, with the alpha first.
const argb = (color: string) => `ff${color.slice(1)}`;

// Overlay leaves the map as drawn at mid grey, so the light a tabletop should start from is the ambient color doubled.
// Under any other blend the ambient color is that light already.
function ambientLight(layer: LightingLayer) {
  if (layer.blendMode !== "overlay") return argb(layer.ambient);
  const doubled = [1, 3, 5].map((at) => Math.min(255, parseInt(layer.ambient.slice(at, at + 2), 16) * 2));
  return `ff${doubled.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

// The UniversalVTT (.dd2vtt) format, less the image, which is added once it is encoded. Positions and sizes are in grid
// squares, so the file works at whatever scale a virtual tabletop shows it. Solids are the outlines of stamps that block
// light. The format has one kind of wall, which blocks sight and light alike, so every wall goes in, and so does every
// secret door, since a portal would give it away.
export function universalVtt(map: MapDocument, settings: ExportSettings, solids: Point[][]) {
  const squares = ({ x, y }: Point) => ({ x: x / map.cellSize, y: y / map.cellSize });
  const lighting = visibleLighting(map);
  const baked = settings.bakeLighting && lighting.length > 0;
  const lights = settings.includeLights ? lighting.flatMap((l) => l.lights.filter((light) => light.on)) : [];
  const structures = structureSight(map);
  const secretDoors = [...map.doors, ...structures.doors].filter((d) => d.secret);
  const sightEdges = [...wallEdges(map.walls, map.doors), ...structures.edges, ...secretDoors];
  const portal = (opening: Segment, closed: boolean) => {
    const [start, end] = doorEnds(opening);
    return {
      position: squares({ x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }),
      bounds: [squares(start), squares(end)],
      rotation: Math.atan2(end.y - start.y, end.x - start.x),
      closed,
      freestanding: false,
    };
  };
  return {
    format: 0.3,
    resolution: {
      map_origin: { x: 0, y: 0 },
      map_size: squares({ x: map.width, y: map.height }),
      pixels_per_grid: settings.pixelsPerSquare,
    },
    line_of_sight: sightEdges.map((s) => [squares({ x: s.x1, y: s.y1 }), squares({ x: s.x2, y: s.y2 })]),
    objects_line_of_sight: solids.filter((o) => o.length >= 3).map((o) => [...o, o[0]].map(squares)),
    // Importers such as Foundry's and Roll20's read an open portal as a window, so every door goes in closed and a bare
    // doorway, already a gap in the sight lines, is left out.
    portals: [
      ...[...map.doors, ...structureDoorsWithArt(map)].filter((d) => !d.secret).map((door) => portal(door, true)),
      ...structures.windows.map((window) => portal(window, false)),
    ],
    // Without the lighting in the image, the tabletop starts from the lighting layer's own darkness.
    environment: {
      baked_lighting: baked,
      ambient_light: !baked && lights.length > 0 ? ambientLight(lighting[0]) : "ffffffff",
    },
    lights: lights.flatMap((light) =>
      roundLights(light).map(({ at, reach }) => ({
        position: squares(at),
        range: reach / map.cellSize,
        intensity: light.intensity,
        color: argb(light.color),
        shadows: !light.global,
      })),
    ),
  };
}
