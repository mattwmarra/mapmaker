<script lang="ts">
  import { terrainNames, type Terrain } from "./traits";

  interface Props {
    terrain: Terrain | null;
    onchange: (terrain: Terrain | null) => void;
    title?: string;
  }

  let { terrain, onchange, title = "What the ground means in a fight" }: Props = $props();
</script>

<select {title} value={terrain ?? ""} onchange={(e) => onchange((e.currentTarget.value || null) as Terrain | null)}>
  <option value="">Open ground</option>
  {#each Object.entries(terrainNames) as [value, name] (value)}
    <option {value}>{name}</option>
  {/each}
</select>

<style>
  select {
    min-width: 0;
    height: 28px;
    background: var(--bg-well);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: inherit;
    font: inherit;
    padding: 0 6px;
  }
</style>
