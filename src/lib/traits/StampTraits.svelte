<script lang="ts">
  import type { Stamp } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import { updateTraits } from "./commands";
  import { traitsOf } from "./traits";
  import TraitsFields from "./TraitsFields.svelte";

  interface Props {
    editor: Editor;
    stamps: Stamp[];
  }

  let { editor, stamps }: Props = $props();

  const assets = $derived([...new Set(stamps.map((s) => s.asset))]);
  const traits = $derived(traitsOf($editor.map, assets[0]));
</script>

<h3 title="Traits belong to the image, so they change every stamp of it on the map">
  {assets.length === 1 ? "Image traits" : `Traits of ${assets.length} images`}
</h3>
<TraitsFields {traits} onchange={(change) => editor.run(updateTraits(assets, change))} />

<style>
  h3 {
    margin: 6px 0 0;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    opacity: 0.7;
  }
</style>
