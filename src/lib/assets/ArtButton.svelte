<script lang="ts">
  import type { ArtPick } from "./artPick.svelte";
  import AssetThumb from "./AssetThumb.svelte";
  import PickerWindow from "./PickerWindow.svelte";
  import type { AssetTab } from "./tabs";

  interface Props {
    art: ArtPick;
    tab: AssetTab;
    // Shown in place of a swatch until art is picked, such as "Pick a texture".
    placeholder: string;
    // What the picker window asks for.
    message: string;
  }

  let { art, tab, placeholder, message }: Props = $props();

  let picker = $state<{ x: number; y: number } | null>(null);

  function openPicker(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
    const box = event.currentTarget.getBoundingClientRect();
    picker = { x: box.left, y: box.bottom + 4 };
  }
</script>

<button class:missing={!art.asset} title={art.name ?? placeholder} onclick={openPicker}>
  {#if art.asset}
    <span class="swatch"><AssetThumb path={art.asset.path} fit="cover" /></span>
    <span class="name">{art.name}</span>
  {:else}
    <span>{placeholder}</span>
  {/if}
</button>

{#if picker}
  <PickerWindow {...picker} {tab} {message} onchoose={(asset) => art.pick(asset)} onclose={() => (picker = null)} />
{/if}

<style>
  button {
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 220px;
    height: 28px;
    padding: 0 8px 0 3px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  button.missing {
    padding-left: 8px;
  }

  /* The swatch leads, since the builder picks art by how it looks; the name is there to tell look-alikes apart. */
  .swatch {
    flex: none;
    width: 44px;
    height: 22px;
    overflow: hidden;
    border-radius: 3px;
  }

  .name,
  button.missing span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button:hover {
    border-color: var(--border-strong);
  }

  button.missing span {
    opacity: 0.6;
  }
</style>
