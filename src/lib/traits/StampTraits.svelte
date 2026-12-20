<script lang="ts">
  import { Assets, type Texture } from "pixi.js";
  import { assetUrl } from "$lib/assets/library";
  import { together, updateStamps, type Command } from "$lib/map/commands";
  import type { Stamp } from "$lib/map/document";
  import type { Editor } from "$lib/map/editor";
  import { onStampLayers } from "$lib/stamps/stampLayers";
  import { carriedLights, followStamps, traitLights } from "$lib/stamps/stampLights";
  import { mountedOnNearest } from "$lib/stamps/wallMount";
  import { updateTraits } from "./commands";
  import { traitsOf, type AssetTraits } from "./traits";
  import TraitsFields from "./TraitsFields.svelte";

  interface Props {
    editor: Editor;
    stamps: Stamp[];
    // Whether wall-mounted stamps slide along their wall in whole squares.
    snap: boolean;
  }

  let { editor, stamps, snap }: Props = $props();

  const assets = $derived([...new Set(stamps.map((s) => s.asset))]);
  const traits = $derived(traitsOf($editor.map, assets[0]));

  // Only the selected stamps go up on a wall, since other copies of the image may stand where they are on purpose.
  async function mount(): Promise<Command[]> {
    const textures = await Promise.all(stamps.map((s) => Assets.load<Texture>(assetUrl(s.asset))));
    const sizes = stamps.map((s, i) => ({ width: textures[i].width * s.scale, height: textures[i].height * s.scale }));
    const changes = mountedOnNearest(editor.map, stamps, sizes, snap);
    const lights = carriedLights(editor.map, new Set(changes.keys()));
    return [onStampLayers((layerId) => updateStamps(layerId, changes)), ...followStamps(lights, stamps, changes)];
  }

  async function change(change: Partial<AssetTraits>) {
    const mounting = change.wallMounted ? await mount() : [];
    editor.run(together([updateTraits(assets, change), ...traitLights(editor.map, assets, change), ...mounting]));
  }
</script>

<h3 title="Traits belong to the image, so they change every stamp of it on the map">
  {assets.length === 1 ? "Image traits" : `Traits of ${assets.length} images`}
</h3>
<TraitsFields {traits} onchange={change} />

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
