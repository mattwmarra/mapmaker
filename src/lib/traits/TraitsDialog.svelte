<script lang="ts">
  import { importAsset } from "$lib/assets/library";
  import { together } from "$lib/map/commands";
  import type { Editor } from "$lib/map/editor";
  import { traitLights } from "$lib/stamps/stampLights";
  import { updateTraits } from "./commands";
  import { editingTraits } from "./editingTraits.svelte";
  import { traitsOf } from "./traits";
  import TraitsFields from "./TraitsFields.svelte";

  let { editor }: { editor: Editor } = $props();

  const request = $derived(editingTraits.request);
  let keys = $state<string[] | null>(null);
  let error = $state("");

  // Traits are kept by the image's key in the map, which only importing the image gives.
  $effect(() => {
    if (!request) return;
    let stale = false;
    keys = null;
    error = "";
    Promise.all(request.paths.map(importAsset))
      .then((found) => {
        if (!stale) keys = found;
      })
      .catch((e) => {
        if (!stale) error = String(e);
      });
    return () => {
      stale = true;
    };
  });

  const close = () => (editingTraits.request = null);
</script>

<svelte:window onkeydown={(e) => request && e.key === "Escape" && close()} />

{#if request}
  <div
    class="backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="Traits"
    tabindex="-1"
    onpointerdown={(e) => e.target === e.currentTarget && close()}
  >
    <div class="dialog">
      <h2>{request.title}</h2>
      {#if error}
        <p class="error">{error}</p>
      {:else if request.paths.length === 0}
        <p class="hint">There are no images here to set traits on.</p>
      {:else if !keys}
        <p class="hint">Reading {request.paths.length} images…</p>
      {:else}
        {@const assets = keys}
        <p class="hint">
          {assets.length === 1 ? "Saved with this map." : `Sets all ${assets.length} images, saved with this map.`}
        </p>
        <TraitsFields
          traits={traitsOf($editor.map, assets[0])}
          onchange={(change) =>
            editor.run(together([updateTraits(assets, change), ...traitLights(editor.map, assets, change)]))}
        />
      {/if}
      <div class="actions">
        <button class="primary" onclick={close}>Done</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: grid;
    place-items: center;
    background: rgb(0 0 0 / 0.5);
  }

  .dialog {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 320px;
    padding: 16px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 4px;
    box-shadow: 0 16px 48px rgb(0 0 0 / 0.5);
    color: var(--text);
    font-size: 12px;
  }

  h2 {
    margin: 0 0 4px;
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .hint {
    margin: 0;
    opacity: 0.6;
  }

  .error {
    margin: 0;
    color: #f2734b;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 4px;
  }

  button {
    border: 1px solid var(--accent);
    border-radius: 3px;
    font: inherit;
    padding: 5px 14px;
  }

  .primary {
    background: var(--accent);
    color: var(--text-on-accent);
  }
</style>
