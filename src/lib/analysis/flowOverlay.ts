import { Container, Graphics, Text } from "pixi.js";
import type { Point } from "$lib/canvas/viewport";
import { midpoint } from "$lib/structures/structures";
import type { Flow } from "./flow";

export const FLOW_COLORS = {
  link: 0xd6d8dc,
  window: 0x6fc3ff,
  choke: 0xf2734b,
  deadEnd: 0xf2c14b,
  entrance: 0x6fd08c,
  fakeLoop: 0x8a8f99,
  focus: 0xd9a441,
};
// One color per loop, so loops that share a room can still be told apart.
export const LOOP_COLORS = [0x6fd08c, 0x6fb7ff, 0xc792ea, 0x4fd1c5, 0xe58fb4];

// The flow view and the ring around a clicked finding, drawn over the map. Sizes go with the map's squares.
export class FlowOverlay {
  readonly root = new Container();
  private lines = new Graphics();
  private distances = new Container();

  constructor() {
    this.root.addChild(this.lines, this.distances);
  }

  draw(flow: Flow | null, focus: Point | null, cellSize: number) {
    const g = this.lines.clear();
    for (const text of this.distances.removeChildren()) text.destroy();
    if (flow) this.drawFlow(flow, cellSize);
    if (focus) g.circle(focus.x, focus.y, cellSize * 0.6).stroke({ color: FLOW_COLORS.focus, width: cellSize * 0.08 });
  }

  private drawFlow(flow: Flow, cellSize: number) {
    const g = this.lines;
    const width = cellSize * 0.06;
    const centers = new Map(flow.spaces.map((s) => [s.id, s.center]));
    const loopColor = new Map<string, number>();
    flow.loops.forEach((loop, i) => {
      const color = loop.fake ? FLOW_COLORS.fakeLoop : LOOP_COLORS[i % LOOP_COLORS.length];
      for (const id of loop.links) if (!loopColor.has(id) || !loop.fake) loopColor.set(id, color);
    });
    for (const passage of flow.passages) {
      const at = midpoint(passage);
      const from = centers.get(passage.from)!;
      g.moveTo(from.x, from.y).lineTo(at.x, at.y);
      if (passage.to) g.lineTo(centers.get(passage.to)!.x, centers.get(passage.to)!.y);
      if (passage.kind === "window") {
        g.stroke({ color: FLOW_COLORS.window, width: width / 2, alpha: 0.6 });
        continue;
      }
      const choke = flow.chokeDoors.has(passage.id);
      const color = choke ? FLOW_COLORS.choke : (loopColor.get(passage.id) ?? FLOW_COLORS.link);
      g.stroke({ color, width: choke ? width * 1.6 : width });
      g.circle(at.x, at.y, width * 1.5).fill(passage.to ? color : FLOW_COLORS.entrance);
    }
    const radius = cellSize * 0.18;
    for (const space of flow.spaces) {
      const { x, y } = space.center;
      const reached = flow.entrances === 0 || flow.distances.has(space.id);
      g.circle(x, y, radius).fill({ color: flow.deadEnds.has(space.id) ? FLOW_COLORS.deadEnd : FLOW_COLORS.link, alpha: reached ? 1 : 0.4 });
      if (flow.chokeRooms.has(space.id)) g.circle(x, y, radius * 1.5).stroke({ color: FLOW_COLORS.choke, width });
      if (space.room?.entrance) g.circle(x, y, radius * 2).stroke({ color: FLOW_COLORS.entrance, width });
      const distance = flow.distances.get(space.id);
      if (distance === undefined) continue;
      const text = new Text({
        text: `${Math.round(distance)} sq`,
        style: { fontFamily: "system-ui, sans-serif", fontSize: cellSize * 0.24, fill: 0xffffff, stroke: { color: 0x1b1d22, width: cellSize * 0.05 } },
      });
      text.anchor.set(0.5, 0);
      text.position.set(x, y + radius * 1.6);
      this.distances.addChild(text);
    }
  }
}
