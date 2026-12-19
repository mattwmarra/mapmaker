<script lang="ts">
  interface Props {
    shown: boolean;
    // What it shows and hides, such as "layer".
    what: string;
    onclick: () => void;
  }

  let { shown, what, onclick }: Props = $props();
</script>

<button class="eye" title={shown ? `Hide ${what}` : `Show ${what}`} {onclick}>
  {#if shown}
    <svg viewBox="0 0 16 16"><path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z" /><circle cx="8" cy="8" r="2" /></svg>
  {/if}
</button>

<style>
  .eye {
    display: grid;
    place-items: center;
    align-self: stretch;
    width: 30px;
    padding: 0;
    background: none;
    border: none;
    border-right: 1px solid var(--bg-raised);
    color: inherit;
  }

  .eye:hover {
    background: var(--bg-hover);
  }

  svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linejoin: round;
  }
</style>
