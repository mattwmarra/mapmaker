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
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 5px;
    color: inherit;
    font: inherit;
  }

  button.on {
    background: #d9a441;
    border-color: #d9a441;
    color: #1b1d22;
  }
</style>
