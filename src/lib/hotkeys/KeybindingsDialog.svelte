<script lang="ts">
  import { actions } from "$lib/actions/actions.svelte";
  import type { Action } from "$lib/actions/action";
  import { hotkeys } from "./hotkeys.svelte";
  import { chordOf, isMac, isModifier } from "./keys";

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  // The keys people look for first lead, then each mode's tools in the order the modes run.
  const GROUP_ORDER = ["File", "Edit", "View", "Modes", "Grid", "Brush", "Place", "Paint", "Structure", "Light", "Mask"];

  let search = $state("");
  let capturing = $state<{ id: string; slot: number } | null>(null);
  // A modifier counts as the key only if it comes up again with nothing pressed alongside it, as Ctrl borrows Edit.
  let heldModifier: string | null = null;
  let note = $state("");

  const rank = (group: string) => {
    const at = GROUP_ORDER.indexOf(group);
    return at === -1 ? GROUP_ORDER.length : at;
  };

  const sections = $derived.by(() => {
    const words = search.trim().toLowerCase();
    const shown = actions.all.filter((a) => !words || `${a.group} ${a.label}`.toLowerCase().includes(words));
    const groups = [...new Set(shown.map((a) => a.group))];
    groups.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    return groups.map((group) => ({ group, actions: shown.filter((a) => a.group === group) }));
  });

  function bind(action: Action, slot: number, chord: string) {
    const keys = [...hotkeys.keys(action.id)];
    const lost = hotkeys.clashes(action.id, chord);
    keys[slot] = chord;
    hotkeys.setKeys(action.id, [...new Set(keys.filter(Boolean))]);
    const label = hotkeys.chordLabel(chord);
    note = lost.length ? `${label} moved here from ${lost.map((a) => `${a.group} › ${a.label}`).join(", ")}` : "";
    capturing = null;
  }

  function clear(action: Action, slot: number) {
    hotkeys.setKeys(
      action.id,
      hotkeys.keys(action.id).filter((_, i) => i !== slot),
    );
    note = "";
  }

  function onkeydown(event: KeyboardEvent) {
    if (!capturing) {
      if (event.key === "Escape") onclose();
      return;
    }
    // Every key is bindable while capturing, Tab and Ctrl+S included, so none of them may reach the page.
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (event.key === "Escape") {
      capturing = null;
      return;
    }
    const chord = chordOf(event, isMac);
    if (isModifier(chord)) {
      heldModifier ??= chord;
      return;
    }
    heldModifier = null;
    bind(actions.get(capturing.id)!, capturing.slot, chord);
  }

  function onkeyup(event: KeyboardEvent) {
    if (!capturing || !heldModifier) return;
    event.preventDefault();
    if (chordOf(event, isMac) === heldModifier) bind(actions.get(capturing.id)!, capturing.slot, heldModifier);
    heldModifier = null;
  }

  function capture(id: string, slot: number) {
    capturing = { id, slot };
    heldModifier = null;
  }
</script>

<svelte:window {onkeydown} {onkeyup} />

<div
  class="backdrop"
  role="dialog"
  aria-modal="true"
  aria-label="Keybindings"
  tabindex="-1"
  onpointerdown={(e) => e.target === e.currentTarget && onclose()}
>
  <div class="dialog">
    <header>
      <h2>Keybindings</h2>
      <!-- svelte-ignore a11y_autofocus -->
      <input type="search" placeholder="Search actions" bind:value={search} autofocus />
    </header>

    <div class="table">
      <div class="row head">
        <span>Name</span>
        <span>Binding 1</span>
        <span>Binding 2</span>
        <span></span>
      </div>
      {#each sections as section (section.group)}
        <div class="group">{section.group}</div>
        {#each section.actions as action (action.id)}
          {@const keys = hotkeys.keys(action.id)}
          <div class="row" title={action.description}>
            <span class="name">{action.label}</span>
            {#each [0, 1] as slot (slot)}
              {@const waiting = capturing?.id === action.id && capturing.slot === slot}
              <span class="binding">
                <button class="key" class:waiting onclick={() => capture(action.id, slot)}>
                  {#if waiting}
                    Press a key
                  {:else if keys[slot]}
                    {hotkeys.chordLabel(keys[slot])}
                  {/if}
                </button>
                {#if keys[slot] && !waiting}
                  <button class="clear" onclick={() => clear(action, slot)} title="Remove this binding">×</button>
                {/if}
              </span>
            {/each}
            <span>
              {#if hotkeys.changes[action.id]}
                <button class="reset" onclick={() => hotkeys.reset(action.id)} title="Back to the default keys">
                  <svg viewBox="0 0 16 16"><path d="M3.5 8a4.5 4.5 0 1 0 1.3-3.2M3.5 2.5v2.5H6" /></svg>
                </button>
              {/if}
            </span>
          </div>
        {/each}
      {/each}
    </div>

    <footer>
      <span class="note">{note || "Click a binding, then press the key. Escape cancels."}</span>
      <button onclick={() => hotkeys.resetAll()} disabled={Object.keys(hotkeys.changes).length === 0}>Reset all</button>
      <button class="primary" onclick={onclose}>Done</button>
    </footer>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: grid;
    place-items: center;
    background: rgb(0 0 0 / 0.5);
  }

  .dialog {
    display: flex;
    flex-direction: column;
    width: 620px;
    height: min(640px, 85vh);
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 16px 48px rgb(0 0 0 / 0.5);
    color: var(--text);
    font-size: 12px;
  }

  header,
  footer {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
  }

  header {
    border-bottom: 1px solid var(--divider);
  }

  footer {
    border-top: 1px solid var(--divider);
  }

  h2 {
    flex: 1;
    margin: 0;
    color: var(--text-strong);
    font-size: 13px;
  }

  input[type="search"] {
    width: 200px;
    padding: 4px 6px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: inherit;
    font: inherit;
  }

  .table {
    flex: 1;
    overflow-y: auto;
  }

  .row {
    display: grid;
    grid-template-columns: 1fr 150px 150px 28px;
    align-items: center;
    gap: 6px;
    min-height: 26px;
    padding: 0 12px;
  }

  .row:not(.head):hover {
    background: var(--bg-raised);
  }

  .head {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--bg-panel);
    border-bottom: 1px solid var(--divider);
    color: var(--text-dim);
    font-size: 11px;
  }

  .group {
    padding: 10px 12px 4px;
    color: var(--text-strong);
    font-size: 11px;
    font-weight: 600;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .binding {
    position: relative;
    display: flex;
  }

  button {
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: inherit;
    font: inherit;
  }

  .key {
    flex: 1;
    height: 22px;
    padding: 0 6px;
    text-align: left;
  }

  .key:hover {
    border-color: var(--border-strong);
  }

  .key.waiting {
    border-color: var(--accent);
    color: var(--text-dim);
  }

  .clear {
    position: absolute;
    top: 3px;
    right: 3px;
    width: 16px;
    height: 16px;
    padding: 0;
    background: none;
    border: none;
    color: var(--text-dim);
    line-height: 1;
    visibility: hidden;
  }

  .binding:hover .clear {
    visibility: visible;
  }

  .clear:hover {
    color: var(--text-strong);
  }

  .reset {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    background: none;
    border: none;
    color: var(--text-dim);
  }

  .reset:hover {
    background: var(--bg-hover);
    color: var(--text-strong);
  }

  svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .note {
    flex: 1;
    color: var(--text-dim);
  }

  footer button {
    padding: 5px 14px;
  }

  footer button:disabled {
    opacity: 0.5;
  }

  .primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--text-on-accent);
  }
</style>
