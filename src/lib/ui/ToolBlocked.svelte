<script lang="ts">
  import { updateGroup } from "$lib/layerGroups/groupCommands";
  import { updateLayer } from "$lib/map/commands";
  import { groupOf, type Layer } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import { layerFor, topmostLayer } from "./modeLayers";

  interface Props {
    editor: Editor;
    layerId: string | null;
    // The kinds of layer the current mode works on.
    kinds: Layer["kind"][];
    onlayer: (id: string) => void;
  }

  let { editor, layerId, kinds, onlayer }: Props = $props();

  const kindNames: Record<Layer["kind"], string> = {
    stamps: "stamp",
    floor: "texture",
    paint: "paint",
    water: "water",
    paths: "path",
    structure: "structure",
    lighting: "lighting",
    labels: "label",
  };

  // Clicks on the map do nothing while the tool is off, so this says why and offers the one click that turns it back on.
  const block = $derived.by(() => {
    if (kinds.length === 0) return null;
    const layer = $editor.map.layers.find((l) => l.id === layerId);
    if (!layer || !kinds.includes(layer.kind)) {
      const other = topmostLayer($editor.map, kinds);
      return {
        reason: `${layer ? `"${layer.name}"` : "No layer"} is not a ${kindNames[kinds[0]]} layer`,
        fix: other ? `Use "${other.name}"` : `Add a ${kindNames[kinds[0]]} layer`,
        action: () => onlayer(other?.id ?? layerFor(editor, kinds)),
      };
    }
    // A hidden or locked group holds back every layer in it, whatever the layer's own setting.
    const group = groupOf($editor.map, layer);
    if (group && !group.visible) {
      return {
        reason: `Group "${group.name}" is hidden`,
        fix: "Show",
        action: () => editor.run(updateGroup(group.id, { visible: true })),
      };
    }
    if (group?.locked) {
      return {
        reason: `Group "${group.name}" is locked`,
        fix: "Unlock",
        action: () => editor.run(updateGroup(group.id, { locked: false })),
      };
    }
    if (!layer.visible) {
      return {
        reason: `"${layer.name}" is hidden`,
        fix: "Show",
        action: () => editor.run(updateLayer(layer.id, { visible: true })),
      };
    }
    if (layer.locked) {
      return {
        reason: `"${layer.name}" is locked`,
        fix: "Unlock",
        action: () => editor.run(updateLayer(layer.id, { locked: false })),
      };
    }
    return null;
  });
</script>

{#if block}
  <div class="blocked" role="status">
    <span>{block.reason}</span>
    <button onclick={block.action}>{block.fix}</button>
  </div>
{/if}

<style>
  .blocked {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 30px;
    padding: 0 3px 0 10px;
    background: #3a2a14;
    border: 1px solid var(--accent);
    border-radius: 3px;
    color: #f1d9a6;
    white-space: nowrap;
  }

  button {
    height: 22px;
    padding: 0 8px;
    background: var(--accent);
    border: none;
    border-radius: 3px;
    color: var(--text-on-accent);
    font: inherit;
    font-weight: 600;
  }
</style>
