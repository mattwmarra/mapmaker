<script lang="ts">
  import type { Point } from "$lib/canvas/viewport";
  import { midpoint } from "$lib/structures/structures";
  import { analysis } from "./analysis.svelte";
  import type { Flow } from "./flow";
  import { FLOW_COLORS, LOOP_COLORS } from "./flowOverlay";

  interface Row {
    label: string;
    color: number;
    // Where each one is, stepped through a click at a time.
    places: Point[];
  }

  const css = (color: number) => `#${color.toString(16).padStart(6, "0")}`;

  // Which place of each row the last click went to.
  let stepped = $state<Record<string, number>>({});

  function rows(flow: Flow): Row[] {
    const centers = new Map(flow.spaces.map((s) => [s.id, s.center]));
    const doors = new Map(flow.passages.map((p) => [p.id, midpoint(p)]));
    const loops = flow.loops.filter((l) => !l.fake);
    const fake = flow.loops.filter((l) => l.fake);
    const unreached = flow.entrances > 0 ? flow.spaces.filter((s) => !flow.distances.has(s.id)) : [];
    const others: Row[] = [
      { label: "Too short to count as loops", color: FLOW_COLORS.fakeLoop, places: fake.map((l) => doors.get(l.links[0])!) },
      { label: "Dead ends", color: FLOW_COLORS.deadEnd, places: [...flow.deadEnds].map((id) => centers.get(id)!) },
      {
        label: "Chokepoints",
        color: FLOW_COLORS.choke,
        places: [...[...flow.chokeRooms].map((id) => centers.get(id)!), ...[...flow.chokeDoors].map((id) => doors.get(id)!)],
      },
      { label: "Out of reach", color: FLOW_COLORS.link, places: unreached.map((s) => s.center) },
    ];
    // No loops is worth knowing, where none of the rest is.
    const loopRow = { label: "Loops", color: LOOP_COLORS[0], places: loops.map((l) => doors.get(l.links[0])!) };
    return [loopRow, ...others.filter((row) => row.places.length > 0)];
  }

  function step(row: Row) {
    const next = ((stepped[row.label] ?? -1) + 1) % row.places.length;
    stepped[row.label] = next;
    analysis.focus = { ...row.places[next] };
  }

  const farthest = $derived(analysis.flow ? Math.max(0, ...analysis.flow.distances.values()) : 0);
</script>

{#if analysis.flowShown && analysis.flow}
  {@const flow = analysis.flow}
  <aside class="flow-panel" aria-label="Flow">
    <h2>Flow</h2>
    <p>{flow.spaces.length} {flow.spaces.length === 1 ? "room" : "rooms"}, {flow.entrances} {flow.entrances === 1 ? "entrance" : "entrances"}</p>
    <ul>
      {#each rows(flow) as row (row.label)}
        <li>
          <button disabled={row.places.length === 0} title="Show the next one" onclick={() => step(row)}>
            <span class="swatch" style:background={css(row.color)}></span>
            <span class="label">{row.label}</span>
            <span>{row.places.length}</span>
          </button>
        </li>
      {/each}
    </ul>
    {#if flow.entrances > 0}
      <p>Farthest room: {Math.round(farthest)} squares in</p>
    {:else}
      <p class="hint">Mark a room as an entrance in its structure, or add a door out of every room, to count distances.</p>
    {/if}
  </aside>
{/if}

<style>
  .flow-panel {
    position: absolute;
    bottom: 8px;
    left: 8px;
    z-index: 5;
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 230px;
    padding: 8px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.4);
    box-sizing: border-box;
    color: var(--text);
    font-size: 12px;
  }

  h2 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
  }

  p {
    margin: 0;
  }

  .hint {
    opacity: 0.6;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  button {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    height: 24px;
    padding: 0 4px;
    background: none;
    border: 1px solid transparent;
    border-radius: 3px;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  button:hover:enabled {
    border-color: var(--border);
  }

  button:disabled {
    opacity: 0.6;
  }

  .label {
    flex: 1;
  }

  .swatch {
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }
</style>
