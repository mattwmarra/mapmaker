import { ArtPick } from "$lib/assets/artPick.svelte";
import type { CanvasTool } from "$lib/canvas/tool";
import type { Editor } from "$lib/map/editor";
import { createPathTool, type PathSettings } from "./pathTool";

// Lays art along curves on a path layer. The art runs along a path rather than tiling, so it is picked apart from the
// textures Paint mode fills with.
export class PathMode {
  settings = $state<PathSettings>({ width: 1, smooth: true, fadeEnds: true, blocksLight: false });
  readonly art = new ArtPick();

  createTool(editor: Editor, layerId: string, snapToGrid: boolean, cellSize: number, scale: number): CanvasTool | null {
    const look = this.art.look(cellSize, scale);
    return look && createPathTool(editor, layerId, this.settings, look.asset, snapToGrid);
  }
}
