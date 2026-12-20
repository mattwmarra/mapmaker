<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    label: string;
    title?: string;
    // Marks the trigger while what it holds is in use, such as an animated light, so nothing set stays out of sight.
    lit?: boolean;
    // Given a way to close, for contents that are done once something in them is chosen.
    children: Snippet<[() => void]>;
  }

  let { label, title, lit = false, children }: Props = $props();

  let open = $state(false);
  let root: HTMLElement;

  const close = () => (open = false);

  function onWindowPointerDown(event: PointerEvent) {
    if (open && !root.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} onkeydown={(e) => e.key === "Escape" && close()} />

<div class="dropdown" bind:this={root}>
  <button class="trigger" class:open class:lit {title} onclick={() => (open = !open)} aria-expanded={open}>
    {label} <span class="caret">▾</span>
  </button>
  {#if open}
    <div class="popup" role="dialog" aria-label={label}>
      {@render children(close)}
    </div>
  {/if}
</div>

<style>
  .dropdown {
    position: relative;
  }

  .trigger {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 8px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    box-sizing: border-box;
    color: inherit;
    font: inherit;
    white-space: nowrap;
  }

  .trigger.lit {
    color: var(--accent);
  }

  .trigger.open {
    border-color: var(--accent);
  }

  .caret {
    opacity: 0.6;
  }

  .popup {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 210px;
    padding: 10px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
  }

  /* Rows of a label, its field and a unit, shared by every dropdown's contents. */
  .popup :global(.row) {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .popup :global(.row > span:first-child) {
    flex: 1;
  }

  .popup :global(.row input:not([type="color"], [type="checkbox"])) {
    width: 48px;
    padding: 2px 4px;
  }

  .popup :global(.unit) {
    width: 16px;
    opacity: 0.6;
  }

  .popup :global(.choices) {
    display: flex;
    gap: 2px;
    padding: 2px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
  }

  .popup :global(.choices button) {
    flex: 1;
    height: 24px;
    padding: 0 8px;
    background: none;
    border: none;
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  .popup :global(.choices button.on) {
    background: var(--bg-active);
    color: var(--text-strong);
  }
</style>
