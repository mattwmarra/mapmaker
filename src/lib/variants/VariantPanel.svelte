<script lang="ts">
  import type { Editor } from "$lib/map/editor";
  import type { Variant } from "$lib/map/document";
  import { addVariant, removeVariant, renameVariant, showVariant } from "./variants";

  interface Props {
    editor: Editor;
  }

  let { editor }: Props = $props();

  let renamingId = $state<string | null>(null);

  function choose(variant: Variant, event: MouseEvent) {
    // The second click of a double-click is skipped, so renaming does not switch twice.
    if (event.detail > 1 || variant.id === editor.map.shownVariant) return;
    editor.run(showVariant(variant.id));
  }

  function finishRename(variant: Variant, name: string) {
    renamingId = null;
    const trimmed = name.trim();
    if (trimmed && trimmed !== variant.name) editor.run(renameVariant(variant.id, trimmed));
  }
</script>

<section>
  <header>
    <h2>Variants</h2>
    <button
      class="icon"
      onclick={() => editor.run(addVariant(`Variant ${$editor.map.variants.length}`))}
      title="New variant, starting from what the map shows now"
    >
      <svg viewBox="0 0 16 16"><rect x="2.5" y="2.5" width="11" height="11" rx="1" /><path d="M8 5v6M5 8h6" /></svg>
    </button>
  </header>

  {#if $editor.map.variants.length === 1}
    <p class="hint">
      A variant keeps which layers show, which lights are on, the lighting's color and darkness, and which doors stand
      open. Walls, rooms and stamps are shared by every variant.
    </p>
  {/if}

  <ul>
    {#each $editor.map.variants as variant, i (variant.id)}
      <li class:active={variant.id === $editor.map.shownVariant}>
        <button
          class="row"
          onclick={(event) => choose(variant, event)}
          ondblclick={() => (renamingId = variant.id)}
          title="Show this variant. Changes to what shows belong to it. Double-click to rename."
        >
          {#if renamingId === variant.id}
            <!-- svelte-ignore a11y_autofocus -->
            <input
              class="name"
              value={variant.name}
              autofocus
              onfocus={(e) => e.currentTarget.select()}
              onclick={(e) => e.stopPropagation()}
              onblur={(e) => finishRename(variant, e.currentTarget.value)}
              onkeydown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") renamingId = null;
              }}
            />
          {:else}
            <span class="name">{variant.name}</span>
          {/if}
        </button>
        {#if i > 0}
          <button class="icon" onclick={() => editor.run(removeVariant(variant.id))} title="Delete variant">
            <svg viewBox="0 0 16 16"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9" /></svg>
          </button>
        {/if}
      </li>
    {/each}
  </ul>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px;
    border-bottom: 1px solid var(--divider);
    background: var(--bg-panel);
    color: var(--text);
    font-size: 12px;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  h2 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
  }

  ul {
    max-height: 20vh;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  button {
    background: none;
    border: none;
    color: inherit;
    font: inherit;
  }

  .row {
    display: flex;
    flex: 1;
    align-items: center;
    min-width: 0;
    padding: 5px 6px;
    border: 1px solid transparent;
    border-radius: 3px;
    text-align: left;
  }

  li.active .row {
    background: var(--bg-hover);
    border-color: var(--accent);
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  input.name {
    padding: 1px 4px;
    background: var(--bg-well);
    border: 1px solid var(--accent);
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  .hint {
    margin: 0;
    font-size: 12px;
    opacity: 0.55;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border-radius: 3px;
    opacity: 0.75;
  }

  .icon:hover {
    background: var(--bg-hover);
    opacity: 1;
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
</style>
