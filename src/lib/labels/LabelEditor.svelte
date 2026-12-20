<script lang="ts">
  import { labelFonts } from "./fonts";
  import { alignAnchor } from "./label";
  import { labelEditing } from "./labelEditing.svelte";

  // Text typed at the label's own size would be too small to read with the map zoomed far out.
  const MIN_FONT_PX = 12;

  // Esc closes the box before it loses focus, so the blur that follows finds nothing to finish.
  function finish(text: string) {
    const open = labelEditing.open;
    labelEditing.open = null;
    open?.finish(text);
  }

  // Enter finishes, so a room number takes no more than typing it; Shift+Enter starts a new line.
  function onkeydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === "Escape") {
      labelEditing.open = null;
    }
  }
</script>

{#if labelEditing.open}
  {@const { label, at, zoom } = labelEditing.open}
  {@const anchor = alignAnchor[label.align] * 100}
  <!-- svelte-ignore a11y_autofocus -->
  <textarea
    value={label.text}
    autofocus
    rows="1"
    spellcheck="false"
    style:left="{at.x}px"
    style:top="{at.y}px"
    style:transform-origin="{anchor}% 50%"
    style:transform="translate(-{anchor}%, -50%) rotate({label.rotation}rad)"
    style:font-family={labelFonts[label.font].family}
    style:font-size="{Math.max(MIN_FONT_PX, label.size * zoom)}px"
    style:color={label.color}
    style:text-align={label.align}
    onfocus={(e) => e.currentTarget.select()}
    onblur={(e) => finish(e.currentTarget.value)}
    {onkeydown}
  ></textarea>
{/if}

<style>
  textarea {
    position: fixed;
    z-index: 10;
    /* Grows with the text as it is typed. */
    field-sizing: content;
    min-width: 2ch;
    margin: 0;
    padding: 2px 6px;
    overflow: hidden;
    resize: none;
    line-height: 1.2;
    /* Covers the label as drawn, so the old text does not show through the new. */
    background: var(--bg-panel);
    border: 1px solid var(--accent);
    border-radius: 3px;
    outline: none;
    white-space: pre;
  }
</style>
