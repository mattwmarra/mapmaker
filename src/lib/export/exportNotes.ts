import type { LightShape, MapDocument } from "$lib/map/document";
import { structureSight } from "$lib/structures/structures";
import type { ExportSettings } from "./exportMap";
import { visibleLighting } from "./universalVtt";

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

// What the chosen format will leave out of the map or only come close to, shown before exporting.
export function exportNotes(map: MapDocument, settings: ExportSettings): string[] {
  if (settings.format !== "uvtt") {
    const sight = map.walls.length + map.doors.length + structureSight(map).edges.length;
    return sight > 0 ? ["Walls and doors are left out of an image. UniversalVTT keeps them."] : [];
  }
  const notes: string[] = [];
  if (settings.includeLights) {
    const lights = visibleLighting(map).flatMap((l) => l.lights);
    const shaped = (shape: LightShape) => lights.filter((l) => !l.shadow && l.shape === shape).length;
    const [cones, lines, gradients] = [shaped("cone"), shaped("line"), shaped("gradient")];
    const shadows = lights.filter((l) => l.shadow).length;
    if (cones > 0) notes.push(`${count(cones, "cone light")} exported as point lights`);
    if (lines > 0) notes.push(`${count(lines, "line light")} exported as rows of point lights`);
    if (gradients > 0) notes.push(`${count(gradients, "gradient light")} left out`);
    if (shadows > 0) notes.push(`${count(shadows, "shadow")} left out`);
  }
  const seeThrough = [...map.walls, ...map.doors].filter((w) => !w.blocksLight).length;
  if (seeThrough > 0) notes.push(`Walls and doors that let light through will block it too (${seeThrough})`);
  return notes;
}
