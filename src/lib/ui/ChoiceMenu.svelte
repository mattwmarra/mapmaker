<script lang="ts" generics="Id extends string">
  import Dropdown from "./Dropdown.svelte";

  interface Props {
    choices: { id: Id; label: string; title: string }[];
    chosen: Id;
    onchoose: (id: Id) => void;
    // Says what is being chosen, for choices whose names alone don't, such as Ask or Wall.
    prefix?: string;
    title?: string;
  }

  let { choices, chosen, onchoose, prefix = "", title }: Props = $props();

  const label = $derived(prefix + (choices.find((c) => c.id === chosen)?.label ?? ""));
</script>

<Dropdown {label} {title}>
  {#snippet children(close)}
    <div class="list" role="menu">
      {#each choices as choice (choice.id)}
        <button
          role="menuitemradio"
          class:on={choice.id === chosen}
          aria-checked={choice.id === chosen}
          title={choice.title}
          onclick={() => {
            onchoose(choice.id);
            close();
          }}
        >
          {choice.label}
        </button>
      {/each}
    </div>
  {/snippet}
</Dropdown>

<style>
  .list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: -6px;
  }

  button {
    height: 28px;
    padding: 0 10px;
    background: none;
    border: none;
    border-radius: 3px;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  button:hover {
    background: var(--bg-hover);
  }

  button.on {
    background: var(--bg-active);
    color: var(--text-strong);
  }
</style>
