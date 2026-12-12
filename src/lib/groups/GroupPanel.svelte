<script lang="ts">
  import { ask } from "@tauri-apps/plugin-dialog";
  import { SvelteSet } from "svelte/reactivity";
  import { librarySources, thumbnailUrl } from "$lib/assets/library";
  import type { Pick } from "$lib/assets/pick";
  import NumberField from "$lib/ui/NumberField.svelte";
  import type { GroupLibrary } from "./groupLibrary.svelte";
  import { groupPick, groupRows, setWeight, subtree, toggleMember, type AssetGroup, type DropPlace } from "./groups";
  import PackTagsDialog from "./PackTagsDialog.svelte";

  interface Props {
    library: GroupLibrary;
    pickedGroupId: string | null;
    onpick: (pick: Pick) => void;
    onstopplacing: () => void;
  }

  let { library, pickedGroupId, onpick, onstopplacing }: Props = $props();

  const DRAG_THRESHOLD = 4;

  let renamingId = $state<string | null>(null);
  let importing = $state(false);
  const expanded = new SvelteSet<string>();
  let press: { id: string; startY: number } | null = null;
  let draggingId = $state<string | null>(null);
  let drop = $state<{ id: string | null; place: DropPlace } | null>(null);
  // The click that ends a drag should not also open or close the dragged group.
  let dragEnded = false;

  const rows = $derived(groupRows(library.groups, expanded));
  // A group places from everything beneath it, so that is what its count shows.
  const counts = $derived(
    new Map(library.groups.map((g) => [g.id, subtree(library.groups, g.id).reduce((n, s) => n + s.members.length, 0)])),
  );

  const fileName = (path: string) => path.split(/[\\/]/).at(-1)?.replace(/\.[^.]+$/, "") ?? path;

  // Clicking the open group again closes it. The second click of a double-click is skipped, so renaming keeps it open.
  async function choose(group: AssetGroup, event: MouseEvent) {
    if (event.detail > 1 || dragEnded) return;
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

  function toggle(id: string) {
    if (expanded.has(id)) expanded.delete(id);
    else expanded.add(id);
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

  function finishRename(group: AssetGroup, name: string) {
    renamingId = null;
    const trimmed = name.trim();
    if (trimmed && trimmed !== group.name) library.update({ ...group, name: trimmed });
  }

  // Pointer events rather than HTML drag and drop, which Tauri's file-drop handling blocks on Windows.
  function onPressStart(event: PointerEvent, id: string) {
    dragEnded = false;
    if (event.button !== 0 || renamingId) return;
    press = { id, startY: event.clientY };
  }

  function onPressMove(event: PointerEvent & { currentTarget: HTMLElement }) {
    if (!press) return;
    if (draggingId === null) {
      if (Math.abs(event.clientY - press.startY) < DRAG_THRESHOLD) return;
      // Capturing only once the drag is real keeps a plain press working as a click.
      event.currentTarget.setPointerCapture(event.pointerId);
      draggingId = press.id;
    }
    drop = dropAt(event.clientX, event.clientY);
  }

  // The middle of a group's row drops into it, its top and bottom edges beside it. A group's member list drops into
  // that group, and the empty space below the tree moves the group to the top level.
  function dropAt(x: number, y: number): { id: string | null; place: DropPlace } | null {
    const target = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-group-id]");
    if (!target) return document.elementFromPoint(x, y)?.closest("ul.groups") ? { id: null, place: "inside" } : null;
    const id = target.dataset.groupId ?? null;
    if (target.dataset.kind === "members") return { id, place: "inside" };
    const rect = target.getBoundingClientRect();
    const at = (y - rect.top) / rect.height;
    return { id, place: at < 0.25 ? "before" : at > 0.75 ? "after" : "inside" };
  }

  function onPressEnd() {
    if (draggingId !== null) {
      dragEnded = true;
      if (drop && drop.id !== draggingId) {
        library.move(draggingId, drop.id, drop.place);
        if (drop.id && drop.place === "inside") expanded.add(drop.id);
      }
    }
    press = null;
    draggingId = null;
    drop = null;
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

  <ul class="groups" class:dropping={drop?.id === null}>
    {#each rows as { kind, group, depth } (`${kind}:${group.id}`)}
      {#if kind === "group"}
        <li
          data-group-id={group.id}
          style:padding-left="{depth * 14}px"
          class:active={library.activeId === group.id}
          class:dragging={draggingId === group.id}
          class:drop-before={drop?.id === group.id && drop.place === "before"}
          class:drop-after={drop?.id === group.id && drop.place === "after"}
          class:drop-inside={drop?.id === group.id && drop.place === "inside"}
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
            onpointerdown={(e) => onPressStart(e, group.id)}
            onpointermove={onPressMove}
            onpointerup={onPressEnd}
            onpointercancel={onPressEnd}
            title={library.activeId === group.id
              ? "Click to stop placing from this asset group (Esc). Double-click to rename. Drag to move."
              : "Place from this asset group and everything in it. Double-click to rename. Drag to move."}
          >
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
            <span class="count">{counts.get(group.id)}</span>
          </button>
          {#if library.activeId === group.id}
            <button class="icon" onclick={() => addSubgroup(group)} title="New sub-group">
              <svg viewBox="0 0 16 16"><path d="M3 3v7.5h4M8 5.5h5M10.5 3v5" /></svg>
            </button>
            <button class="icon" onclick={() => remove(group)} title="Delete asset group">
              <svg viewBox="0 0 16 16"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9" /></svg>
            </button>
          {/if}
        </li>
      {:else}
        {#each group.members as member (member.path)}
          <li class="member" data-group-id={group.id} data-kind="members" style:padding-left="{depth * 14 + 14}px">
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
    box-shadow: inset 0 2px #d9a441;
  }

  li.drop-after,
  ul.dropping li:last-child {
    box-shadow: inset 0 -2px #d9a441;
  }

  li.drop-inside .row {
    border-color: #d9a441;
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
    padding-top: 2px;
    padding-bottom: 2px;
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
