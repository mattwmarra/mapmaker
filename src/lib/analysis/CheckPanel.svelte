<script lang="ts">
  import { blockingStamps, loadOutlines } from "$lib/lighting/outlines";
  import type { Editor } from "$lib/map/editor";
  import { analysis } from "./analysis.svelte";
  import { checkMap, type CheckKind, type Finding } from "./checks";

  interface Props {
    editor: Editor;
  }

  let { editor }: Props = $props();

  // Rechecks once edits settle, so the list keeps up as problems are fixed without slowing a drag.
  const CHECK_DELAY_MS = 400;
  const headings: Record<CheckKind, string> = {
    leak: "Light leaks",
    narrow: "Narrow passages",
    sourceless: "Lights with no source",
    empty: "Empty rooms",
    partial: "Squares partly blocked",
  };

  let findings = $state.raw<Finding[] | null>(null);
  let picked = $state<Finding | null>(null);
  const groups = $derived(
    (Object.keys(headings) as CheckKind[])
      .map((kind) => ({ kind, found: (findings ?? []).filter((f) => f.kind === kind) }))
      .filter((group) => group.found.length > 0),
  );

  $effect(() => {
    if (!analysis.checking) return;
    const map = $editor.map;
    let stale = false;
    const timer = window.setTimeout(async () => {
      // An image that will not load, such as one from a pack since moved, leaves every stamp out of the partly blocked
      // check rather than holding up the rest.
      const outlines = await loadOutlines(blockingStamps(map)).catch(() => []);
      if (!stale) findings = checkMap(map, outlines);
    }, CHECK_DELAY_MS);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  });

  function show(finding: Finding) {
    picked = finding;
    analysis.focus = { ...finding.at };
  }

  function close() {
    analysis.checking = false;
    analysis.focus = null;
    findings = null;
  }
</script>

{#if analysis.checking}
  <aside class="check-panel" aria-label="Map checks">
    <header>
      <h2>Check map</h2>
      <button class="icon" title="Close" onclick={close}>×</button>
    </header>
    {#if findings === null}
      <p class="hint">Checking…</p>
    {:else if findings.length === 0}
      <p class="hint">Nothing to fix. The map is ready to export.</p>
    {/if}
    {#each groups as group (group.kind)}
      <h3>{headings[group.kind]} ({group.found.length})</h3>
      <ul>
        {#each group.found as finding, i (i)}
          <li>
            <button class="row" class:picked={picked === finding} title="Show it on the map" onclick={() => show(finding)}>
              {finding.text}
            </button>
          </li>
        {/each}
      </ul>
    {/each}
  </aside>
{/if}

<style>
  .check-panel {
    position: absolute;
    top: 48px;
    right: 8px;
    z-index: 5;
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 270px;
    max-height: calc(100% - 64px);
    overflow: hidden auto;
    padding: 8px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.4);
    box-sizing: border-box;
    color: var(--text);
    font-size: 12px;
  }

  header {
    display: flex;
    align-items: center;
  }

  h2 {
    flex: 1;
  }

  h2,
  h3 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
  }

  h3 {
    margin-top: 4px;
    opacity: 0.7;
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
    background: none;
    border: 1px solid transparent;
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  .row {
    width: 100%;
    padding: 3px 6px;
    text-align: left;
  }

  .row:hover {
    border-color: var(--border);
  }

  .row.picked {
    background: var(--bg-hover);
    box-shadow: inset 2px 0 var(--accent);
  }

  .icon {
    width: 26px;
    height: 26px;
    padding: 0;
  }
</style>
