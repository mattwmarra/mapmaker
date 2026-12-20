<script lang="ts">
  interface Props {
    name: string;
    renaming: boolean;
    // Null when the rename is called off.
    onrename: (name: string | null) => void;
  }

  let { name, renaming, onrename }: Props = $props();

  function finish(typed: string) {
    const trimmed = typed.trim();
    onrename(trimmed && trimmed !== name ? trimmed : null);
  }
</script>

{#if renaming}
  <!-- svelte-ignore a11y_autofocus -->
  <input
    class="name"
    value={name}
    autofocus
    onfocus={(e) => e.currentTarget.select()}
    onclick={(e) => e.stopPropagation()}
    onblur={(e) => finish(e.currentTarget.value)}
    onkeydown={(e) => {
      if (e.key === "Enter") e.currentTarget.blur();
      if (e.key === "Escape") onrename(null);
    }}
  />
{:else}
  <span class="name">{name}</span>
{/if}

<style>
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  input.name {
    background: var(--bg-well);
    border: 1px solid var(--accent);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 2px 4px;
  }
</style>
