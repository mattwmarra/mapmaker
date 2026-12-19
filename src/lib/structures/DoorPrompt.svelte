<script lang="ts">
  import type { Join } from "./joining";

  interface Props {
    // Null cancels, and the room goes unbuilt.
    onanswer: (join: Join | null) => void;
  }

  let { onanswer }: Props = $props();
</script>

<!-- The shared walls are lit on the canvas, so the question only needs to say what they are. -->
<div class="prompt" role="dialog" aria-label="Join rooms">
  <p>This room touches others along the highlighted walls. How should it join them?</p>
  <div class="buttons">
    <button class="primary" title="A door into each room it touches" onclick={() => onanswer("door")}>Door</button>
    <button title="Esc" onclick={() => onanswer("wall")}>Solid wall</button>
    <button title="One room with no wall between" onclick={() => onanswer("open")}>Open</button>
    <button title="Leave the room unbuilt" onclick={() => onanswer(null)}>Cancel</button>
  </div>
  <p class="hint">"When rooms touch" in the bar answers this for every room.</p>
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
    background: var(--bg-panel);
    border: 1px solid var(--accent);
    border-radius: 4px;
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.45);
    color: var(--text);
    font-size: 12px;
  }

  p {
    margin: 0 0 8px;
  }

  .hint {
    margin: 8px 0 0;
    font-size: 12px;
    opacity: 0.6;
  }

  .buttons {
    display: flex;
    gap: 6px;
    justify-content: flex-end;
  }

  button {
    height: 26px;
    padding: 0 10px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  button.primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--text-on-accent);
  }
</style>
