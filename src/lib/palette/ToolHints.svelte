<script lang="ts">
  import { actions } from "$lib/actions/actions.svelte";
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import { toolHints } from "./hints";

  let { scopes }: { scopes: string[] } = $props();

  const hints = $derived(toolHints(actions.all, scopes));
  const keyed = $derived(
    hints.keyed.map((a) => ({ id: a.id, key: hotkeys.label(a.id), label: a.label })).filter((k) => k.key),
  );
</script>

<!-- A status line along the bottom of the canvas, so the keys for what is in hand are always in view. -->
<div class="hints">
  {#if hints.description}<span class="description">{hints.description}</span>{/if}
  {#each keyed as { id, key, label } (id)}
    <span><kbd>{key}</kbd> {label}</span>
  {/each}
  {#each hints.pointer as hint (hint)}
    <span>{hint}</span>
  {/each}
</div>

<style>
  .hints {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 14px;
    height: 24px;
    padding: 0 8px;
    background: var(--bg-panel);
    border-top: 1px solid var(--divider);
    color: var(--text);
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    pointer-events: none;
  }

  .description {
    opacity: 0.7;
  }

  kbd {
    padding: 0 4px;
    border: 1px solid var(--border-strong);
    border-radius: 3px;
    font: inherit;
    font-size: 11px;
  }
</style>
