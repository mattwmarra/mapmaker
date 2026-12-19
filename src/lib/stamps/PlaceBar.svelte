<script lang="ts">
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import type { PlaceOrder } from "./placeOrder";

  interface Props {
    blocksLight: boolean;
    // While placing from a group, which draws a new asset after every stamp.
    order: PlaceOrder | null;
  }

  let { blocksLight = $bindable(), order }: Props = $props();

  // The order is plain, so the bar follows it to know when there is nothing further back.
  let atStart = $state(true);
  $effect(() => {
    if (!order) return;
    const follow = () => (atStart = order.at === 0);
    follow();
    return order.subscribe(follow);
  });
</script>

{#if order?.varied}
  <div class="order">
    <button
      onclick={() => order.back()}
      disabled={atStart}
      title={hotkeys.title("Previous asset, back to the stamp just placed", "stamp.previous")}
      aria-label="Previous asset"
    >
      <svg viewBox="0 0 16 16"><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
    </button>
    <button onclick={() => order.forward()} title={hotkeys.title("Another asset from the group", "stamp.next")} aria-label="Next asset">
      <svg viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5" /></svg>
    </button>
  </div>
{/if}
<button
  class="toggle"
  class:on={blocksLight}
  onclick={() => (blocksLight = !blocksLight)}
  aria-pressed={blocksLight}
  title="Stamps placed cast shadows from local lights, from the outline of their image"
>
  Blocks light
</button>

<style>
  button {
    height: 28px;
    padding: 0 8px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  button.on {
    background: var(--bg-active);
    border-color: var(--border-active);
    color: var(--text-strong);
  }

  .order {
    display: flex;
    gap: 2px;
  }

  .order button {
    display: grid;
    place-items: center;
    width: 28px;
    padding: 0;
  }

  .order button:disabled {
    opacity: 0.4;
  }

  svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
