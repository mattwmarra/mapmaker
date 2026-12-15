import { describe, expect, it } from "vitest";
import { createMap, createPaintLayer, createWaterLayer } from "$lib/map/document";
import { setLayerTerrain, updateTraits } from "./commands";
import { noTraits, traitsOf } from "./traits";

describe("traitsOf", () => {
  it("gives an asset with none set no traits", () => {
    expect(traitsOf(createMap("Crypt", 10, 10), "crate.png")).toEqual(noTraits());
  });

  it("reads the traits set on an asset", () => {
    const map = createMap("Crypt", 10, 10);
    updateTraits(["crate.png"], { terrain: "blocks", cover: "half" }).apply(map);

    expect(traitsOf(map, "crate.png")).toEqual({ ...noTraits(), terrain: "blocks", cover: "half" });
  });
});

describe("updateTraits", () => {
  it("changes only the traits given, on every asset", () => {
    const map = createMap("Crypt", 10, 10);
    updateTraits(["torch.png"], { wallMounted: true }).apply(map);
    updateTraits(["torch.png", "brazier.png"], { terrain: "hazard" }).apply(map);

    expect(traitsOf(map, "torch.png")).toMatchObject({ terrain: "hazard", wallMounted: true });
    expect(traitsOf(map, "brazier.png")).toMatchObject({ terrain: "hazard", wallMounted: false });
  });

  it("puts every asset's traits back on undo", () => {
    const map = createMap("Crypt", 10, 10);
    updateTraits(["torch.png"], { wallMounted: true }).apply(map);
    const command = updateTraits(["torch.png", "brazier.png"], { terrain: "hazard" });
    command.apply(map);
    command.revert(map);

    expect(map.traits).toEqual({ "torch.png": { ...noTraits(), wallMounted: true } });
  });
});

describe("setLayerTerrain", () => {
  it("sets a paint layer's terrain and takes it back on undo", () => {
    const map = createMap("Crypt", 10, 10);
    const mud = createPaintLayer("Mud");
    map.layers.push(mud);
    const command = setLayerTerrain(mud.id, "difficult");

    command.apply(map);
    expect(mud.terrain).toBe("difficult");
    command.revert(map);
    expect(mud.terrain).toBeNull();
  });

  it("refuses a layer that holds no terrain of its own", () => {
    const map = createMap("Crypt", 10, 10);
    const water = createWaterLayer("Water");
    map.layers.push(water);

    expect(() => setLayerTerrain(water.id, "hazard").apply(map)).toThrow();
  });
});
