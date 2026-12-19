<script lang="ts">
  import LockIcon from "./LockIcon.svelte";

  interface Props {
    locked: boolean;
    what: string;
    onclick: () => void;
  }

  let { locked, what, onclick }: Props = $props();
</script>

<button class="lock" class:on={locked} title={locked ? `Unlock ${what}` : `Lock ${what}`} {onclick}>
  <LockIcon />
</button>

<style>
  /* Faint until its row is hovered, so every row offers a lock without the unlocked ones looking locked. */
  .lock {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    background: none;
    border: none;
    border-radius: 3px;
    color: inherit;
    opacity: 0.25;
  }

  .lock:hover {
    background: var(--bg-hover);
  }

  :global(li:hover) .lock,
  .lock.on {
    opacity: 1;
  }
</style>
