<script lang="ts">
  import { ask } from "$lib/ui/dialogs";
  import { SvelteSet } from "svelte/reactivity";
  import AssetThumb from "$lib/assets/AssetThumb.svelte";
  import { librarySources } from "$lib/assets/library";
  import { selectAssets } from "$lib/assets/multiSelect";
  import { sourceFor, type Pick } from "$lib/assets/pick";
  import { hotkeys } from "$lib/hotkeys/hotkeys.svelte";
  import { editTraits } from "$lib/traits/editingTraits.svelte";
  import NumberField from "$lib/ui/NumberField.svelte";
  import type { GroupLibrary } from "./groupLibrary.svelte";
  import { GroupDrag } from "./groupDrag.svelte";
  import { groupPick, groupRows, setWeight, subtree, toggleMember, type AssetGroup } from "./groups";
  import PackTagsDialog from "./PackTagsDialog.svelte";

  interface Props {
    library: GroupLibrary;
    picked: Pick | null;
    onpick: (pick: Pick) => void;
    onstopplacing: () => void;
  }

  let { library, picked, onpick, onstopplacing }: Props = $props();

  let renamingId = $state<string | null>(null);
  let importing = $state(false);
  const expanded = new SvelteSet<string>();
  let anchor: string | null = null;

  const drag = new GroupDrag((id, drop) => {
    library.move(id, drop.id, drop.place);
    if (drop.id && drop.place === "inside") expanded.add(drop.id);
  });

  const rows = $derived(groupRows(library.groups, expanded));
  const pickedGroupId = $derived(picked?.groupId ?? null);
  // Members picked one by one, rather than the group as a whole.
  const pickedPaths = $derived(picked && !picked.groupId ? picked.assets.map((a) => a.path) : []);
  // A group places from everything beneath it, so that is what its count shows.
  const counts = $derived(
    new Map(library.groups.map((g) => [g.id, subtree(library.groups, g.id).reduce((n, s) => n + s.members.length, 0)])),
  );

  const fileName = (path: string) => path.split(/[\\/]/).at(-1)?.replace(/\.[^.]+$/, "") ?? path;

  // Clicking the open group again closes it. The second click of a double-click is skipped, so renaming keeps it open.
  async function choose(group: AssetGroup, event: MouseEvent) {
    if (event.detail > 1 || drag.ended) return;
    if (library.activeId === group.id) {
      library.activeId = null;
      expanded.delete(group.id);
      if (pickedGroupId === group.id) onstopplacing();
      return;
    }
    library.activeId = group.id;
    expanded.add(group.id);
    onpick(groupPick(group, library.groups, await librarySources()));
  }

  // Members select like assets in the browser. Each keeps its weight in the group, so placing several still favors
  // the heavier ones.
  async function pickMember(group: AssetGroup, path: string, event: MouseEvent) {
    const order = group.members.map((m) => m.path);
    const keys = { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey };
    const next = selectAssets(order, pickedPaths, anchor, path, keys);
    anchor = next.anchor;
    const sources = await librarySources();
    const assets = next.selected.flatMap((p) => {
      const source = sourceFor(p, sources);
      const weight = group.members.find((m) => m.path === p)?.weight ?? picked?.assets.find((a) => a.path === p)?.weight ?? 1;
      return source ? [{ path: p, pixelsPerCell: source.pixelsPerCell, weight }] : [];
    });
    onpick({ groupId: null, assets });
  }

  function toggle(id: string) {
    if (expanded.has(id)) expanded.delete(id);
    else expanded.add(id);
  }

  // A new group opens ready to name, and the focused name scrolls it into view.
  function addGroup() {
    const group = library.add([]);
    expanded.add(group.id);
    renamingId = group.id;
  }

  function addSubgroup(parent: AssetGroup) {
    const group = library.add([], parent.id);
    expanded.add(parent.id);
    renamingId = group.id;
  }

  async function remove(group: AssetGroup) {
    const below = subtree(library.groups, group.id).length - 1;
    if (below > 0) {
      const sure = await ask(`Delete "${group.name}" and the ${below} groups inside it?`, {
        title: "Delete asset group",
        kind: "warning",
      });
      if (!sure) return;
    }
    library.remove(group.id);
  }

  function editGroupTraits(group: AssetGroup) {
    const paths = subtree(library.groups, group.id).flatMap((g) => g.members.map((m) => m.path));
    editTraits(group.name, [...new Set(paths)]);
  }

  function finishRename(group: AssetGroup, name: string) {
    renamingId = null;
    const trimmed = name.trim();
    if (trimmed && trimmed !== group.name) library.update({ ...group, name: trimmed });
  }
</script>

<section>
  <header>
    <h2 title="Keep favorite assets together, and place from a group at random">Asset Groups</h2>
    <div class="tools">
      <button class="icon" onclick={() => (importing = true)} title="Import groups from a DungeonDraft pack's tags">
        <svg viewBox="0 0 16 16">
          <path d="M2.5 5 8 2.5 13.5 5v6L8 13.5 2.5 11Z" />
          <path d="M2.5 5 8 7.5 13.5 5M8 7.5v6" />
        </svg>
      </button>
      <button class="icon" onclick={addGroup} title="New asset group">
        <svg viewBox="0 0 16 16"><rect x="2.5" y="2.5" width="11" height="11" rx="1" /><path d="M8 5v6M5 8h6" /></svg>
      </button>
    </div>
  </header>

  {#if library.groups.length === 0}
    <p class="hint">No asset groups</p>
  {/if}

  <ul class="groups" class:dropping={drag.drop?.id === null}>
    {#each rows as { kind, group, depth } (`${kind}:${group.id}`)}
      {#if kind === "group"}
        <li
          data-group-id={group.id}
          style:padding-left="{depth * 14}px"
          class:active={library.activeId === group.id}
          class:dragging={drag.draggingId === group.id}
          class:drop-before={drag.drop?.id === group.id && drag.drop.place === "before"}
          class:drop-after={drag.drop?.id === group.id && drag.drop.place === "after"}
          class:drop-inside={drag.drop?.id === group.id && drag.drop.place === "inside"}
        >
          <button
            class="caret"
            class:open={expanded.has(group.id)}
            onclick={() => toggle(group.id)}
            aria-label={expanded.has(group.id) ? "Collapse" : "Expand"}
          >
            <svg viewBox="0 0 16 16"><path d="M6 4l4 4-4 4" /></svg>
          </button>
          <button
            class="row"
            class:placing={pickedGroupId === group.id}
            onclick={(event) => choose(group, event)}
            ondblclick={() => (renamingId = group.id)}
            onpointerdown={(e) => renamingId || drag.start(e, group.id)}
            onpointermove={(e) => drag.move(e)}
            onpointerup={() => drag.end()}
            onpointercancel={() => drag.end()}
            title={library.activeId === group.id
              ? `${hotkeys.title("Click to stop placing from this asset group", "selection.escape")}. Double-click to rename. Drag to move.`
              : "Place from this asset group and everything in it. Double-click to rename. Drag to move."}
          >
            {#if renamingId === group.id}
              <!-- svelte-ignore a11y_autofocus -->
              <input
                class="name"
                value={group.name}
                autofocus
                onfocus={(e) => e.currentTarget.select()}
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
            <span class="count">{counts.get(group.id)}</span>
          </button>
          {#if library.activeId === group.id}
            <button class="icon" onclick={() => addSubgroup(group)} title="New sub-group">
              <svg viewBox="0 0 16 16"><path d="M3 3v7.5h4M8 5.5h5M10.5 3v5" /></svg>
            </button>
            <button class="icon" onclick={() => editGroupTraits(group)} title="Set traits on every asset in the group">
              <svg viewBox="0 0 16 16"><path d="M8 2 13 4v4c0 3-2.2 5-5 6-2.8-1-5-3-5-6V4z" /></svg>
            </button>
            <button class="icon" onclick={() => remove(group)} title="Delete asset group">
              <svg viewBox="0 0 16 16"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9" /></svg>
            </button>
          {/if}
        </li>
      {:else}
        {#each group.members as member (member.path)}
          <li
            class="member"
            class:picked={pickedPaths.includes(member.path)}
            data-group-id={group.id}
            data-kind="members"
            style:padding-left="{depth * 14 + 14}px"
          >
            <button
              class="pick"
              onclick={(event) => pickMember(group, member.path, event)}
              title="Place this asset. Ctrl+click or Shift+click to place from several."
            >
              <span class="swatch"><AssetThumb path={member.path} lazy /></span>
              <span class="name" title={member.path}>{fileName(member.path)}</span>
            </button>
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
          {#if library.activeId === group.id && !library.groups.some((g) => g.parentId === group.id)}
            <li class="hint" style:padding-left="{depth * 14 + 14}px">
              Hover an asset below and click its star to add it here.
            </li>
          {/if}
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
    border-bottom: 1px solid var(--divider);
    background: var(--bg-panel);
    color: var(--text);
    font-size: 12px;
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
    color: var(--text-strong);
    font-size: 11px;
    font-weight: 600;
  }

  ul {
    max-height: 25vh;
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
    border-radius: 3px;
    text-align: left;
  }

  li.active .row {
    background: var(--bg-hover);
  }

  .row.placing {
    border-color: var(--accent);
  }

  .caret {
    display: grid;
    flex: none;
    place-items: center;
    width: 16px;
    height: 24px;
    padding: 0;
    opacity: 0.6;
  }

  .caret svg {
    width: 10px;
    height: 10px;
    transition: transform 0.1s;
  }

  .caret.open svg {
    transform: rotate(90deg);
  }

  li.dragging {
    opacity: 0.4;
  }

  li.drop-before {
    box-shadow: inset 0 2px var(--accent);
  }

  li.drop-after,
  ul.dropping li:last-child {
    box-shadow: inset 0 -2px var(--accent);
  }

  li.drop-inside .row {
    border-color: var(--accent);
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
    background: var(--bg-well);
    border: 1px solid var(--accent);
    border-radius: 3px;
    color: inherit;
    font: inherit;
  }

  .count {
    opacity: 0.55;
    font-size: 12px;
  }

  .member {
    padding-top: 2px;
    padding-bottom: 2px;
  }

  .pick {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 1px;
    border: 1px solid transparent;
    border-radius: 3px;
    text-align: left;
  }

  .pick:hover {
    background: var(--bg-raised);
  }

  .member.picked .pick {
    border-color: var(--accent);
  }

  .member .swatch {
    flex: none;
    width: 28px;
    height: 28px;
    background: var(--bg-raised);
    border-radius: 3px;
  }

  .member :global(input) {
    width: 44px;
  }

  .hint {
    margin: 0;
    padding-top: 2px;
    padding-bottom: 2px;
    font-size: 12px;
    opacity: 0.55;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 3px;
    opacity: 0.75;
  }

  .icon:hover {
    background: var(--bg-hover);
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
