<script lang="ts">
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import { modes, type Mode } from "./modes";

  interface Props {
    chosen: Mode;
    // Differs from the chosen mode while another is borrowed on a held key.
    active: Mode;
    onmode: (mode: Mode) => void;
  }

  let { chosen, active, onmode }: Props = $props();
</script>

<!-- A borrowed mode is outlined rather than filled, so a held key never looks like a switch for good. -->
<div class="mode-bar" role="radiogroup" aria-label="Mode">
  {#each modes as mode (mode.id)}
    {@const key = hotkeys.label(`mode.${mode.id}`)}
    <button
      role="radio"
      aria-checked={mode.id === chosen}
      class:chosen={mode.id === chosen}
      class:borrowed={mode.id === active && active !== chosen}
      title={mode.description}
      onclick={() => onmode(mode.id)}
    >
      <svg viewBox="0 0 16 16"><path d={mode.icon} /></svg>
      <span>{mode.label}</span>
      {#if key}<kbd>{key}</kbd>{/if}
    </button>
  {/each}
</div>

<style>
  .mode-bar {
    display: flex;
    align-items: center;
    height: 28px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    box-sizing: border-box;
  }

  button {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 100%;
    padding: 0 7px;
    background: none;
    border: none;
    border-radius: 3px;
    color: inherit;
    font: inherit;
    font-size: 12px;
  }

  button:hover:not(.chosen) {
    background: var(--bg-raised);
  }

  /* Tab toggles Edit rather than counting on with the number keys, so it sits apart from them. */
  button:last-child {
    margin-left: 3px;
    border-left: 1px solid var(--border);
    border-radius: 0 4px 4px 0;
  }

  button.chosen {
    background: var(--bg-active);
    color: var(--text-strong);
  }

  button.borrowed {
    outline: 1px dashed var(--accent);
    outline-offset: -3px;
    color: var(--accent);
  }

  svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  kbd {
    font: inherit;
    font-size: 10px;
    opacity: 0.55;
  }
</style>
