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

<!-- Down the canvas's left edge like Photoshop's toolbar. A borrowed mode is outlined rather than filled, so a held key
     never looks like a switch for good. -->
<div class="mode-bar" role="radiogroup" aria-label="Mode" aria-orientation="vertical">
  {#each modes as mode (mode.id)}
    <button
      role="radio"
      aria-checked={mode.id === chosen}
      aria-label={mode.label}
      class:chosen={mode.id === chosen}
      class:borrowed={mode.id === active && active !== chosen}
      title="{hotkeys.title(mode.label, `mode.${mode.id}`)}. {mode.description}"
      onclick={() => onmode(mode.id)}
    >
      <svg viewBox="0 0 16 16"><path d={mode.icon} /></svg>
    </button>
  {/each}
</div>

<style>
  .mode-bar {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    width: 36px;
    padding: 6px 0;
    background: var(--bg-panel);
    border-right: 1px solid var(--divider);
    box-sizing: border-box;
  }

  button {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    background: none;
    border: none;
    border-radius: var(--radius);
    color: inherit;
  }

  button:hover:not(.chosen) {
    background: var(--bg-hover);
  }

  /* Tab toggles Edit rather than counting on with the number keys, so it sits apart from them. */
  button:last-child {
    position: relative;
    margin-top: 9px;
  }

  button:last-child::before {
    content: "";
    position: absolute;
    top: -6px;
    left: 4px;
    right: 4px;
    border-top: 1px solid var(--border);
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
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
