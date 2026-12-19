<script lang="ts">
  let { blocksLight = $bindable() }: { blocksLight: boolean } = $props();
</script>

<button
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
</style>
