<script lang="ts">
  let { children } = $props();

  // The webview's own shortcuts reload, print, search or navigate the page, which a desktop app never does.
  const browserKeys = new Set(["f3", "f5", "f7", "browserback", "browserforward", "browserrefresh"]);
  const browserCtrlKeys = new Set(["f", "g", "h", "j", "p", "r", "u"]);

  const isTextField = (target: EventTarget | null) =>
    target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

  function onKeyDown(event: KeyboardEvent) {
    const key = event.key.toLowerCase();
    const ctrl = event.ctrlKey || event.metaKey;
    if (
      browserKeys.has(key) ||
      (ctrl && browserCtrlKeys.has(key)) ||
      (event.altKey && (key === "arrowleft" || key === "arrowright") && !isTextField(event.target))
    ) {
      event.preventDefault();
    }
  }

  // Text fields keep the cut, copy and paste menu.
  function onContextMenu(event: MouseEvent) {
    if (!isTextField(event.target)) event.preventDefault();
  }
</script>

<svelte:window onkeydown={onKeyDown} oncontextmenu={onContextMenu} />

{@render children()}

<style>
  :global(body) {
    user-select: none;
    cursor: default;
  }

  :global(img) {
    -webkit-user-drag: none;
  }
</style>
