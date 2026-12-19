<script lang="ts">
  import { tick } from "svelte";
  import { decimals, scrubbed, scrubbedLog, snap } from "./scrub";

  interface Props {
    value: number;
    min?: number;
    max?: number;
    step?: number;
    // For sizes, where a fixed step is too coarse at the small end and too slow at the large end.
    logarithmic?: boolean;
    // Narrows a stepped value further, for fields that only accept some values in their range.
    constrain?: (value: number) => number;
    oninput?: (value: number) => void;
    onchange: (value: number) => void;
  }

  let {
    value,
    min = -Infinity,
    max = Infinity,
    step = 1,
    logarithmic = false,
    constrain = (v) => v,
    oninput,
    onchange,
  }: Props = $props();

  const DRAG_THRESHOLD = 3;

  let input: HTMLInputElement;
  let editing = $state(false);
  let preview = $state<number | null>(null);
  // The drag is measured from where it started, because live previews feed new values back in mid-drag.
  let drag: { start: number; lastX: number; total: number; moved: boolean } | null = null;

  const range = $derived({ min, max, step });
  const text = $derived((preview ?? value).toFixed(decimals(step)));

  function onpointerdown(event: PointerEvent & { currentTarget: HTMLInputElement }) {
    if (editing || event.button !== 0) return;
    // Stops the click from focusing the field, so a drag never starts a text edit.
    event.preventDefault();
    drag = { start: value, lastX: event.clientX, total: 0, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onpointermove(event: PointerEvent) {
    if (!drag) return;
    drag.total += (event.clientX - drag.lastX) * (event.shiftKey ? 0.1 : 1);
    drag.lastX = event.clientX;
    if (!drag.moved && Math.abs(drag.total) < DRAG_THRESHOLD) return;
    drag.moved = true;
    preview = constrain((logarithmic ? scrubbedLog : scrubbed)(drag.start, drag.total, range));
    oninput?.(preview);
  }

  async function onpointerup() {
    if (!drag) return;
    const { moved, start } = drag;
    drag = null;
    if (moved) {
      if (preview !== null && preview !== start) onchange(preview);
      preview = null;
      return;
    }
    editing = true;
    await tick();
    input.focus();
    input.select();
  }

  function commitTyped() {
    if (!editing) return;
    editing = false;
    const typed = input.value.trim();
    // Show the stored value again; if the edit changes it, the new value arrives through props.
    input.value = text;
    if (typed === "" || Number.isNaN(Number(typed))) return;
    const next = constrain(snap(Number(typed), range));
    if (next !== value) onchange(next);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Enter") input.blur();
    if (event.key === "Escape") {
      editing = false;
      input.value = text;
      input.blur();
    }
  }
</script>

<input
  bind:this={input}
  class:editing
  type="text"
  inputmode="decimal"
  value={text}
  readonly={!editing}
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  {onkeydown}
  onblur={commitTyped}
/>

<style>
  input {
    width: 64px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
    text-align: center;
    cursor: ew-resize;
    user-select: none;
  }

  input.editing {
    cursor: text;
    user-select: text;
    border-color: var(--accent);
  }
</style>
