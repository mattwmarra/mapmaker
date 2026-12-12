import { describe, expect, it } from "vitest";
import { createMap, parseMap } from "./document";

describe("parseMap", () => {
  it("reads back a serialized map", () => {
    const map = createMap("Crypt", 20, 15, 128);

    expect(parseMap(JSON.stringify(map))).toEqual(map);
  });

  it("rejects maps from an unknown format version", () => {
    expect(() => parseMap('{"version": 7}')).toThrow("Unsupported map version: 7");
  });
});
