import { isAnimated } from "$lib/lighting/animation";
import { layerShown, type LightShape, type MapDocument } from "$lib/map/document";
import { structureSight } from "$lib/structures/structures";
import { ANIMATION_SIZE } from "./animatedExport";
import { exportSize, type ExportSettings } from "./exportMap";
import { visibleLighting } from "./universalVtt";

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

function animationNotes(map: MapDocument, settings: ExportSettings) {
  const notes: string[] = [];
  const { width, height } = exportSize(map, settings.pixelsPerSquare);
  if (Math.max(width, height) > ANIMATION_SIZE) {
    notes.push(`Over ${ANIMATION_SIZE} px on a side, the video is slow to export and heavy for a tabletop to play`);
  }
  if (!visibleLighting(map).some((layer) => layer.lights.some(isAnimated))) {
    notes.push("No light flickers or pulses, so every frame is the same");
  }
  return notes;
}

// How to bring the scene into Foundry, and what it leaves out or shows differently.
function foundryNotes(map: MapDocument, settings: ExportSettings) {
  const notes = ["Unzip into Foundry's Data folder, then import the scene.json inside into a new scene"];
  const lights = visibleLighting(map).flatMap((l) => l.lights).filter((l) => l.on);
  const gradients = lights.filter((l) => l.shape === "gradient").length;
  const edges = lights.filter((l) => l.shape === "edge").length;
  if (settings.includeLights && gradients > 0) notes.push(`${count(gradients, "gradient light")} left out`);
  if (settings.includeLights && edges > 0) notes.push(`${count(edges, "edge light")} left out`);
  if (settings.audience === "gm" && map.layers.some((l) => l.kind === "labels" && layerShown(map, l) && l.gmOnly && l.labels.length > 0)) {
    notes.push("Labels on GM-only layers become map notes that players can see too");
  }
  return notes;
}

// What the chosen format will leave out of the map or only come close to, shown before exporting.
export function exportNotes(map: MapDocument, settings: ExportSettings): string[] {
  // Players at a table read the walls off the art, so a print misses nothing the sight lines held.
  if (settings.format === "pdf") return [];
  if (settings.format === "foundry") return foundryNotes(map, settings);
  if (settings.format !== "uvtt") {
    const sight = map.walls.length + map.doors.length + structureSight(map).edges.length;
    const notes = sight > 0 ? ["Walls and doors are left out of an image. UniversalVTT keeps them."] : [];
    return settings.format === "webm" ? [...animationNotes(map, settings), ...notes] : notes;
  }
  const notes: string[] = [];
  if (settings.includeLights) {
    const lights = visibleLighting(map).flatMap((l) => l.lights);
    const shaped = (shape: LightShape) => lights.filter((l) => !l.shadow && l.shape === shape).length;
    const [cones, lines, gradients, edges] = [shaped("cone"), shaped("line"), shaped("gradient"), shaped("edge")];
    const shadows = lights.filter((l) => l.shadow).length;
    if (cones > 0) notes.push(`${count(cones, "cone light")} exported as point lights`);
    if (lines > 0) notes.push(`${count(lines, "line light")} exported as rows of point lights`);
    if (gradients > 0) notes.push(`${count(gradients, "gradient light")} left out`);
    if (edges > 0) notes.push(`${count(edges, "edge light")} left out`);
    if (shadows > 0) notes.push(`${count(shadows, "shadow")} left out`);
  }
  const seeThrough = [...map.walls, ...map.doors].filter((w) => !w.blocksLight).length;
  if (seeThrough > 0) notes.push(`Walls and doors that let light through will block it too (${seeThrough})`);
  return notes;
}
