// A way between two places, such as a door between two rooms. Two doors between the same rooms are two links.
export interface Link {
  id: string;
  from: string;
  to: string;
  length: number;
}

// A cycle of links, and how far it is to walk around it.
export interface Loop {
  links: string[];
  length: number;
}

const other = (link: Link, node: string) => (link.from === node ? link.to : link.from);

function linksByNode(nodes: string[], links: Link[]) {
  const by = new Map(nodes.map((node) => [node, [] as Link[]]));
  for (const link of links) {
    by.get(link.from)!.push(link);
    by.get(link.to)!.push(link);
  }
  return by;
}

// Dijkstra over walking length from every source at once, leaving out one link if asked. The graphs are a map's rooms,
// small enough that scanning for the nearest node beats keeping a heap.
function shortest(nodes: string[], links: Link[], sources: string[], without?: Link) {
  const by = linksByNode(nodes, links);
  const distance = new Map(sources.map((node) => [node, 0]));
  const via = new Map<string, Link>();
  const done = new Set<string>();
  for (;;) {
    let next: string | null = null;
    for (const [node, d] of distance) if (!done.has(node) && (next === null || d < distance.get(next)!)) next = node;
    if (next === null) return { distance, via };
    done.add(next);
    for (const link of by.get(next)!) {
      if (link === without) continue;
      const to = other(link, next);
      const d = distance.get(next)! + link.length;
      if (d < (distance.get(to) ?? Infinity)) {
        distance.set(to, d);
        via.set(to, link);
      }
    }
  }
}

export function distancesFrom(nodes: string[], links: Link[], sources: string[]) {
  return shortest(nodes, links, sources).distance;
}

// One loop for each link that closes a cycle: the link and the shortest way back around to it. Together they cover
// every cycle in the graph, the way a Melan diagram's loops are counted.
export function findLoops(nodes: string[], links: Link[]): Loop[] {
  const seen = new Set<string>();
  const tree = new Set<Link>();
  for (const root of nodes) {
    if (seen.has(root)) continue;
    seen.add(root);
    const { via } = shortest(nodes, links, [root]);
    for (const [node, link] of via) {
      seen.add(node);
      tree.add(link);
    }
  }
  const loops = new Map<string, Loop>();
  for (const link of links.filter((l) => !tree.has(l))) {
    const { distance, via } = shortest(nodes, links, [link.from], link);
    if (!distance.has(link.to)) continue;
    const path = [link];
    for (let node = link.to; node !== link.from; ) {
      const step = via.get(node)!;
      path.push(step);
      node = other(step, node);
    }
    const ids = path.map((l) => l.id);
    loops.set(ids.toSorted().join(" "), { links: ids, length: distance.get(link.to)! + link.length });
  }
  return [...loops.values()];
}

// The nodes and links whose removal splits the graph: articulation points and bridges, by Tarjan's low-link walk.
export function findChokepoints(nodes: string[], links: Link[]) {
  const by = linksByNode(nodes, links);
  const order = new Map<string, number>();
  const low = new Map<string, number>();
  const points = new Set<string>();
  const bridges = new Set<string>();
  const visit = (node: string, from: Link | null) => {
    order.set(node, order.size);
    low.set(node, order.get(node)!);
    let children = 0;
    for (const link of by.get(node)!) {
      // Skipping the link walked in by, rather than the node it came from, keeps two doors between the same rooms a loop.
      if (link === from) continue;
      const next = other(link, node);
      if (order.has(next)) {
        low.set(node, Math.min(low.get(node)!, order.get(next)!));
        continue;
      }
      children++;
      visit(next, link);
      low.set(node, Math.min(low.get(node)!, low.get(next)!));
      if (low.get(next)! > order.get(node)!) bridges.add(link.id);
      if (from && low.get(next)! >= order.get(node)!) points.add(node);
    }
    if (!from && children > 1) points.add(node);
  };
  for (const node of nodes) if (!order.has(node)) visit(node, null);
  return { points, bridges };
}
