<script lang="ts">
  import Menu from "./Menu.svelte";
  import { modes, type Mode } from "./modes";

  let { mode, onmode }: { mode: Mode; onmode: (mode: Mode) => void } = $props();

  let open = $state(false);
  let root: HTMLElement;

  const entries = $derived(
    modes.map((m) => ({ label: m.label, shortcut: m.shortcut, checked: m.id === mode, action: () => onmode(m.id) })),
  );

  function onWindowPointerDown(event: PointerEvent) {
    if (open && !root.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} onkeydown={(e) => e.key === "Escape" && (open = false)} />

<div class="mode-selector" bind:this={root}>
  <Menu
    label={modes.find((m) => m.id === mode)?.label ?? ""}
    {entries}
    {open}
    dropdown
    onopen={() => (open = true)}
    onclose={() => (open = false)}
    onhover={() => {}}
  />
</div>

<style>
  .mode-selector {
    position: absolute;
    top: 8px;
    left: 8px;
    z-index: 5;
    color: #d6d8dc;
    font-size: 13px;
    border-radius: 5px;
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.35);
  }
</style>
