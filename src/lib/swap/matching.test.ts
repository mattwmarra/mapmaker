import { describe, expect, it } from "vitest";
import { createMap, createStampLayer, createStructureLayer, type MapDocument } from "$lib/map/document";
import { rectangleShape } from "$lib/shapes/shapes";
import { createStamp } from "$lib/stamps/stamp";
import { createRoom, createStructure } from "$lib/structures/structures";
import { matchingStamps } from "./matching";

// Two stamp layers, each with barrels and a crate in the room from (0, 0) to (500, 500) and a barrel outside it.
function cellar() {
  const map = createMap("Cellar", 10, 10, 100);
  const room = createRoom(rectangleShape({ x: 0, y: 0 }, { x: 500, y: 500 }), null);
  const structures = createStructureLayer("Walls");
  structures.structures = [createStructure(room, null, null, null)];
  const layers = [createStampLayer("Props", 100), createStampLayer("Clutter", 100)];
  for (const layer of layers) {
    layer.stamps = [
      createStamp("barrel.png", { x: 100, y: 100 }, 1),
      createStamp("barrel.png", { x: 300, y: 300 }, 1),
      createStamp("crate.png", { x: 200, y: 200 }, 1),
      createStamp("barrel.png", { x: 800, y: 800 }, 1),
    ];
  }
  map.layers = [structures, ...layers];
  const [props, clutter] = layers.map((l) => l.stamps.map((s) => s.id));
  return { map, layers, props, clutter };
}

const matching = (map: MapDocument, id: string, scope: "room" | "layer" | "map") =>
  matchingStamps(map, new Set([id]), scope);

describe("matchingStamps", () => {
  it("selects the asset in the room the stamp stands in", () => {
    const { map, props } = cellar();

    expect(matching(map, props[0], "room")).toEqual([props[0], props[1]]);
  });

  it("selects nothing in a room for a stamp outside every room", () => {
    const { map, props } = cellar();

    expect(matching(map, props[3], "room")).toEqual([]);
  });

  it("selects the asset across the stamp's layer", () => {
    const { map, props } = cellar();

    expect(matching(map, props[0], "layer")).toEqual([props[0], props[1], props[3]]);
  });

  it("selects the asset on every stamp layer but hidden and locked ones", () => {
    const { map, layers, props, clutter } = cellar();

    expect(matching(map, props[2], "map")).toEqual([props[2], clutter[2]]);
    layers[1].locked = true;
    expect(matching(map, props[2], "map")).toEqual([props[2]]);
  });

  it("matches every asset among the selected stamps", () => {
    const { map, props } = cellar();

    expect(matchingStamps(map, new Set([props[0], props[2]]), "room")).toEqual(props.slice(0, 3));
  });
});
