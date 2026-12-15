import { describe, expect, it } from "vitest";
import { distancesFrom, findChokepoints, findLoops, type Link } from "./graph";

// Links written "a-b", each one square long unless given a length.
function linked(...pairs: (string | [string, number])[]): { nodes: string[]; links: Link[] } {
  const links = pairs.map((pair, i) => {
    const [ends, length] = typeof pair === "string" ? [pair, 1] : pair;
    const [from, to] = ends.split("-");
    return { id: `${ends}#${i}`, from, to, length };
  });
  return { nodes: [...new Set(links.flatMap((l) => [l.from, l.to]))], links };
}

describe("findLoops", () => {
  it("finds no loop in a branching dungeon", () => {
    const { nodes, links } = linked("a-b", "b-c", "b-d");

    expect(findLoops(nodes, links)).toEqual([]);
  });

  it("finds a ring of rooms as one loop, with its walking length", () => {
    const { nodes, links } = linked("a-b", "b-c", "c-d", ["d-a", 3]);

    const loops = findLoops(nodes, links);

    expect(loops).toHaveLength(1);
    expect(loops[0].links).toHaveLength(4);
    expect(loops[0].length).toBe(6);
  });

  it("counts two doors between the same rooms as a loop", () => {
    const { nodes, links } = linked("a-b", "a-b");

    expect(findLoops(nodes, links).map((l) => l.length)).toEqual([2]);
  });

  it("finds each of two loops that share a room", () => {
    const { nodes, links } = linked("a-b", "b-c", "c-a", "c-d", "d-e", "e-c");

    expect(findLoops(nodes, links)).toHaveLength(2);
  });
});

describe("findChokepoints", () => {
  it("finds the room and doors a chain hangs on", () => {
    const { nodes, links } = linked("a-b", "b-c");

    const { points, bridges } = findChokepoints(nodes, links);

    expect([...points]).toEqual(["b"]);
    expect(bridges.size).toBe(2);
  });

  it("finds nothing in a ring", () => {
    const { nodes, links } = linked("a-b", "b-c", "c-a");

    const { points, bridges } = findChokepoints(nodes, links);

    expect(points.size + bridges.size).toBe(0);
  });

  it("finds the room joining two rings and nothing else", () => {
    const { nodes, links } = linked("a-b", "b-c", "c-a", "c-d", "d-e", "e-c");

    const { points, bridges } = findChokepoints(nodes, links);

    expect([...points]).toEqual(["c"]);
    expect(bridges.size).toBe(0);
  });

  it("does not take a second door between two rooms for a chokepoint", () => {
    const { nodes, links } = linked("a-b", "a-b", "b-c");

    expect([...findChokepoints(nodes, links).bridges]).toEqual(["b-c#2"]);
  });
});

describe("distancesFrom", () => {
  it("walks the shorter way to each room from the nearest source", () => {
    const { nodes, links } = linked(["a-b", 2], ["b-c", 2], ["a-c", 5], ["d-c", 1]);

    const distances = distancesFrom(nodes, links, ["a", "d"]);

    expect(Object.fromEntries(distances)).toEqual({ a: 0, b: 2, c: 1, d: 0 });
  });

  it("leaves out rooms there is no way to", () => {
    const { nodes, links } = linked("a-b", "c-d");

    expect(distancesFrom(nodes, links, ["a"]).has("c")).toBe(false);
  });
});
