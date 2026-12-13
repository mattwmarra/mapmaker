import type { Point } from "$lib/canvas/viewport";
import { lightReach } from "$lib/lighting/light";
import type { LightingLayer, MapDocument } from "$lib/map/document";
import { structureSight } from "$lib/structures/structures";
import { doorEnds, type Segment, wallEdges } from "$lib/walls/walls";

// The UniversalVTT (.dd2vtt) format, less the image, which is added once it is encoded.
// Positions and sizes are in grid squares, so the file works at whatever scale a virtual tabletop shows it.
export function universalVtt(map: MapDocument, pixelsPerGrid: number) {
  const squares = ({ x, y }: Point) => ({ x: x / map.cellSize, y: y / map.cellSize });
  const lighting = map.layers.filter((l): l is LightingLayer => l.kind === "lighting" && l.visible);
  // Only round lights have a VTT equivalent, and the format has no shadows.
  const lights = lighting.flatMap((l) => l.lights).filter((l) => l.shape === "circle" && !l.shadow);
  // Walls that let light through, like windows, do not block sight either.
  const structures = structureSight(map);
  const sightEdges = [...wallEdges(map.walls.filter((w) => w.blocksLight), map.doors), ...structures.edges];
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
      pixels_per_grid: pixelsPerGrid,
    },
    line_of_sight: sightEdges.map((s) => [squares({ x: s.x1, y: s.y1 }), squares({ x: s.x2, y: s.y2 })]),
    objects_line_of_sight: [],
    // The format has no windows, and importers such as Roll20 read an open portal as one.
    portals: [
      ...[...map.doors, ...structures.doors].map((door) => portal(door, !door.open)),
      ...structures.windows.map((window) => portal(window, false)),
    ],
    environment: { baked_lighting: lighting.length > 0, ambient_light: "ffffffff" },
    lights: lights.map((light) => ({
      position: squares({ x: light.x1, y: light.y1 }),
      range: lightReach(light) / map.cellSize,
      intensity: light.intensity,
      // ARGB, with the alpha first.
      color: `ff${light.color.slice(1)}`,
      shadows: !light.global,
    })),
  };
}
