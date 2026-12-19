import { Graphics } from "pixi.js";
import type { CanvasContext, CanvasTool } from "$lib/canvas/tool";
import type { Point } from "$lib/canvas/viewport";
import type { EditableLayer } from "$lib/edit/editable";
import { ACCENT, boundsOf } from "$lib/edit/gizmo";
import { offsetBy } from "$lib/edit/transform";
import { together, updateLayer, type Command } from "$lib/map/commands";
import type { MapDocument } from "$lib/map/document";
import type { Editor } from "$lib/map/editor";
import { transformShape } from "$lib/shapes/shapes";

const membersOf = (map: MapDocument, groupId: string) => map.layers.filter((l) => l.group === groupId);

// Everything on the group's layers moves by the offset, masks included, as one undo step. Each kind of layer moves its
// items the way Edit mode does. Null when a layer has no room for them, as a room can't land on another structure's.
export function movedGroup(
  map: MapDocument,
  groupId: string,
  offset: Point,
  editableOf: (layerId: string) => EditableLayer,
): Command | null {
  const commands: Command[] = [];
  for (const layer of membersOf(map, groupId)) {
    const editable = editableOf(layer.id);
    const ids = editable.ids();
    if (ids.length > 0) {
      const edit = editable.grab(ids)({ kind: "move", offset });
      if (!edit) return null;
      commands.push(edit.command);
    }
    if (layer.mask) {
      const strokes = layer.mask.strokes.map((s) => ({ ...s, shape: transformShape(s.shape, offsetBy(offset)) }));
      commands.push(updateLayer(layer.id, { mask: { ...layer.mask, strokes } }));
    }
  }
  return together(commands);
}

// Like Photoshop's move tool on a picked group, a drag anywhere moves all of it. The group's view slides while dragging
// and the move lands on release, so a big group drags without redrawing every layer in it on each frame.
export function createGroupMoveTool(
  editor: Editor,
  groupId: string,
  editableOf: (layerId: string) => EditableLayer,
  snap: boolean,
): CanvasTool {
  const outline = new Graphics();
  // Rooms keep to the grid, so a group holding any moves by whole squares.
  const squares = snap || membersOf(editor.map, groupId).some((l) => l.kind === "structure");
  let canvas: CanvasContext;
  let drag: { from: Point; offset: Point } | null = null;
  let unsubscribe = () => {};

  function draw() {
    outline.clear();
    const points = membersOf(editor.map, groupId).flatMap((layer) => {
      const editable = editableOf(layer.id);
      return editable.ids().flatMap((id) => editable.outline(id, canvas).flat());
    });
    if (points.length === 0) return;
    const box = boundsOf(points);
    const { x, y } = drag?.offset ?? { x: 0, y: 0 };
    outline.rect(box.x + x, box.y + y, box.width, box.height).stroke({ color: ACCENT, width: 1, pixelLine: true });
  }

  return {
    attach(context) {
      canvas = context;
      canvas.overlay.addChild(outline);
      canvas.setCursor("move");
      // Undoing a move, or any other change to the group, moves its outline too.
      unsubscribe = editor.subscribe(draw);
    },
    detach() {
      unsubscribe();
      if (drag) canvas.scene.offsetGroup(groupId, { x: 0, y: 0 });
      outline.destroy();
    },
    down(point) {
      drag = { from: point, offset: { x: 0, y: 0 } };
    },
    move(point) {
      if (!drag) return;
      const cell = editor.map.cellSize;
      const x = point.x - drag.from.x;
      const y = point.y - drag.from.y;
      drag.offset = squares ? { x: Math.round(x / cell) * cell, y: Math.round(y / cell) * cell } : { x, y };
      canvas.scene.offsetGroup(groupId, drag.offset);
      draw();
    },
    up() {
      if (!drag) return;
      const { offset } = drag;
      drag = null;
      const command = offset.x === 0 && offset.y === 0 ? null : movedGroup(editor.map, groupId, offset, editableOf);
      if (command) editor.run(command);
      else {
        canvas.scene.offsetGroup(groupId, { x: 0, y: 0 });
        draw();
      }
    },
    leave: () => {},
    viewChanged: () => {},
  };
}
