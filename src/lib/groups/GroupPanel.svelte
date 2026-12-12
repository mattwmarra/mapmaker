<script lang="ts">
  import { librarySources, thumbnailUrl } from "$lib/assets/library";
  import type { Pick } from "$lib/assets/pick";
  import NumberField from "$lib/ui/NumberField.svelte";
  import type { GroupLibrary } from "./groupLibrary.svelte";
  import { groupPick, setWeight, toggleMember, type AssetGroup } from "./groups";
  import PackTagsDialog from "./PackTagsDialog.svelte";

  interface Props {
    library: GroupLibrary;
    pickedGroupId: string | null;
    onpick: (pick: Pick) => void;
    onstopplacing: () => void;
  }

  let { library, pickedGroupId, onpick, onstopplacing }: Props = $props();

  let renamingId = $state<string | null>(null);
  let importing = $state(false);

  const fileName = (path: string) => path.split(/[\\/]/).at(-1)?.replace(/\.[^.]+$/, "") ?? path;

  // Clicking the open group again closes it. The second click of a double-click is skipped, so renaming keeps it open.
  async function choose(group: AssetGroup, event: MouseEvent) {
    if (event.detail > 1) return;
    if (library.activeId === group.id) {
      library.activeId = null;
      if (pickedGroupId === group.id) onstopplacing();
      return;
    }
    library.activeId = group.id;
    onpick(groupPick(group, await librarySources()));
  }

  function finishRename(group: AssetGroup, name: string) {
    renamingId = null;
    const trimmed = name.trim();
    if (trimmed && trimmed !== group.name) library.update({ ...group, name: trimmed });
  }
</script>

<section>
  <header>
    <h2>Asset Groups</h2>
    <div class="tools">
      <button class="icon" onclick={() => (importing = true)} title="Import groups from a DungeonDraft pack's tags">
        <svg viewBox="0 0 16 16">
          <path d="M2.5 5 8 2.5 13.5 5v6L8 13.5 2.5 11Z" />
          <path d="M2.5 5 8 7.5 13.5 5M8 7.5v6" />
        </svg>
      </button>
      <button class="icon" onclick={() => library.add([])} title="New asset group">
        <svg viewBox="0 0 16 16"><rect x="2.5" y="2.5" width="11" height="11" rx="1" /><path d="M8 5v6M5 8h6" /></svg>
      </button>
    </div>
  </header>

  {#if library.groups.length === 0}
    <p class="hint">Make an asset group to keep favorite assets together and place them at random.</p>
  {/if}

  <ul>
    {#each library.groups as group (group.id)}
      <li class:active={library.activeId === group.id}>
        <button
          class="row"
          class:placing={pickedGroupId === group.id}
          onclick={(event) => choose(group, event)}
          ondblclick={() => (renamingId = group.id)}
          aria-expanded={library.activeId === group.id}
          title={library.activeId === group.id
            ? "Click to close this asset group and stop placing from it (Esc). Double-click to rename."
            : "Open this asset group and place from it. Double-click to rename."}
        >
          <svg class="caret" viewBox="0 0 16 16"><path d="M6 4l4 4-4 4" /></svg>
          {#if renamingId === group.id}
            <!-- svelte-ignore a11y_autofocus -->
            <input
              class="name"
              value={group.name}
              autofocus
              onclick={(e) => e.stopPropagation()}
              onblur={(e) => finishRename(group, e.currentTarget.value)}
              onkeydown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") renamingId = null;
              }}
            />
          {:else}
            <span class="name">{group.name}</span>
          {/if}
          <span class="count">{group.members.length}</span>
        </button>
        {#if library.activeId === group.id}
          <button class="icon" onclick={() => library.remove(group.id)} title="Delete asset group">
            <svg viewBox="0 0 16 16"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9" /></svg>
          </button>
        {/if}
      </li>

      {#if library.activeId === group.id}
        {#each group.members as member (member.path)}
          <li class="member">
            <img src={thumbnailUrl(member.path)} alt="" draggable="false" loading="lazy" />
            <span class="name" title={member.path}>{fileName(member.path)}</span>
            <NumberField
              value={member.weight}
              min={1}
              max={100}
              logarithmic
              onchange={(weight) => library.update(setWeight(group, member.path, weight))}
            />
            <button
              class="icon"
              onclick={() => library.update(toggleMember(group, member.path))}
              title="Remove from group"
            >
              <svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /></svg>
            </button>
          </li>
        {:else}
          <li class="hint">Hover an asset below and click its star to add it here.</li>
        {/each}
      {/if}
    {/each}
  </ul>
</section>

{#if importing}
  <PackTagsDialog {library} onclose={() => (importing = false)} />
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px;
    border-bottom: 1px solid #33363e;
    background: #24272e;
    color: #d6d8dc;
    font-size: 13px;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .tools {
    display: flex;
    gap: 2px;
  }

  h2 {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
  }

  ul {
    max-height: 240px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  button {
    background: none;
    border: none;
    color: inherit;
    font: inherit;
  }

  .row {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 5px 6px;
    border: 1px solid transparent;
    border-radius: 4px;
    text-align: left;
  }

  li.active .row {
    background: #33363e;
  }

  .row.placing {
    border-color: #d9a441;
  }

  .caret {
    flex: none;
    width: 10px;
    height: 10px;
    opacity: 0.6;
    transition: transform 0.1s;
  }

  li.active .caret {
    transform: rotate(90deg);
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  input.name {
    padding: 1px 4px;
    background: #1b1d22;
    border: 1px solid #d9a441;
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  .count {
    opacity: 0.55;
    font-size: 12px;
  }

  .member {
    padding: 2px 0 2px 14px;
  }

  .member img {
    width: 28px;
    height: 28px;
    object-fit: contain;
    background: #2b2e36;
    border-radius: 3px;
  }

  .member :global(input) {
    width: 44px;
  }

  .hint {
    margin: 0;
    padding: 2px 0 2px 14px;
    font-size: 12px;
    opacity: 0.55;
  }

  p.hint {
    padding-left: 0;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 4px;
    opacity: 0.75;
  }

  .icon:hover {
    background: #33363e;
    opacity: 1;
  }

  svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
