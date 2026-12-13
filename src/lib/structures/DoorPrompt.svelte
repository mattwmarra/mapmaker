<script lang="ts">
  interface Props {
    // A new room joining a structure, rather than a door going into a wall its rooms already share.
    joining: boolean;
    // Null cancels: the room goes unbuilt, or the wall stays as it is.
    onanswer: (withDoor: boolean | null) => void;
  }

  let { joining, onanswer }: Props = $props();
</script>

<!-- The shared walls are lit on the canvas, so the question only needs to say what they are. -->
<div class="prompt" role="dialog" aria-label={joining ? "Join structures" : "Add door"}>
  <p>
    {joining
      ? "This room touches a structure along the highlighted wall. Put a door there?"
      : "Put a door in the highlighted wall?"}
  </p>
  <div class="buttons">
    <button class="primary" onclick={() => onanswer(true)}>Door here</button>
    {#if joining}
      <button onclick={() => onanswer(false)}>Solid wall</button>
    {/if}
    <button onclick={() => onanswer(null)} title="Esc">Cancel</button>
  </div>
</div>

<style>
  .prompt {
    position: absolute;
    top: 48px;
    left: 50%;
    z-index: 6;
    transform: translateX(-50%);
    max-width: 360px;
    padding: 10px 12px;
    background: #24272e;
    border: 1px solid #d9a441;
    border-radius: 6px;
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.45);
    color: #d6d8dc;
    font-size: 13px;
  }

  p {
    margin: 0 0 8px;
  }

  .buttons {
    display: flex;
    gap: 6px;
    justify-content: flex-end;
  }

  button {
    height: 26px;
    padding: 0 10px;
    background: #1b1d22;
    border: 1px solid #3a3e47;
    border-radius: 4px;
    color: inherit;
    font: inherit;
  }

  button.primary {
    background: #d9a441;
    border-color: #d9a441;
    color: #1b1d22;
  }
</style>
