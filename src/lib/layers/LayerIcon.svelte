<script lang="ts">
  import type { Layer } from "$lib/map/document";

  let { kind }: { kind: Layer["kind"] } = $props();
</script>

<svg viewBox="0 0 16 16" aria-hidden="true">
  {#if kind === "stamps"}
    <rect x="2.5" y="3.5" width="11" height="9" rx="1" />
    <path d="M2.5 11l3.5-3.5 2.5 2.5 1.5-1.5 3.5 3.5" />
  {:else if kind === "floor"}
    <path d="M2.5 2.5h11v11h-11zM2.5 6.2h11M2.5 9.8h11M6 2.5v3.7M10 6.2v3.6M6 9.8v3.7" />
  {:else if kind === "paint"}
    <path d="M13.5 2.5 8 8M8 8l-1.5 1.5c-1-.2-2.2.2-2.7 1.2-.5 1-.3 2.2-1.3 2.8 1.6.6 3.6.3 4.6-.8.6-.7.7-1.6.4-2.2L9 9" />
  {:else if kind === "water"}
    <path d="M2 5.5c2-1.5 4-1.5 6 0s4 1.5 6 0M2 8.5c2-1.5 4-1.5 6 0s4 1.5 6 0M2 11.5c2-1.5 4-1.5 6 0s4 1.5 6 0" />
  {:else if kind === "paths"}
    <path d="M2.5 13.5C2.5 9 7.5 9.5 7.5 6c0-2-1.5-3.5-1.5-3.5M8 13.5C8 9 13 9.5 13 6c0-2-1.5-3.5-1.5-3.5" />
  {:else if kind === "structure"}
    <path d="M2.5 13.5V6L8 2.5 13.5 6v7.5zM6.5 13.5v-4h3v4" />
  {:else if kind === "labels"}
    <path d="M3.5 4.5v-2h9v2M8 2.5v11M6 13.5h4" />
  {:else}
    <path d="M8 2a4 4 0 0 0-2.4 7.2c.5.4.9 1 .9 1.6V12h3v-1.2c0-.6.4-1.2.9-1.6A4 4 0 0 0 8 2Z" />
    <path d="M6.5 14h3" />
  {/if}
</svg>

<style>
  svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
</style>
