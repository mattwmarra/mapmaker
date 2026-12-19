<script lang="ts">
  // Selecting is Place mode with nothing picked, where clicks edit stamps instead of placing them.
  let { hint }: { hint: "placing" | "selecting" | "scattering" } = $props();
</script>

{#if hint === "placing"}
  <div class="hint" title="R turns the next stamp 90°, Shift+R turns it back and Alt+R turns it 15°. F flips it. Hold Ctrl to move, turn or resize placed stamps.">
    <span><kbd>R</kbd> Turn</span>
    <span><kbd>F</kbd> Flip</span>
    <span><kbd>Ctrl</kbd> Edit</span>
  </div>
{:else if hint === "selecting"}
  <div class="hint" title="Nothing is picked, so clicks select, move, turn and resize stamps. Pick an asset to place it.">
    <span>Click to select · Pick an asset to place</span>
  </div>
{:else}
  <div class="hint" title="Hold Ctrl to move, turn or resize stamps without leaving Scatter mode.">
    <span><kbd>Ctrl</kbd> Edit</span>
  </div>
{/if}

<style>
  .hint {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 28px;
    padding: 0 8px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    box-sizing: border-box;
    opacity: 0.85;
  }

  kbd {
    padding: 0 4px;
    border: 1px solid var(--border-strong);
    border-radius: 3px;
    font: inherit;
    font-size: 11px;
  }
</style>
