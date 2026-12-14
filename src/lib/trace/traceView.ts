import { convertFileSrc } from "@tauri-apps/api/core";
import { Assets, Sprite, Texture } from "pixi.js";
import type { Trace } from "./trace";
import { traceStatus } from "./traceStatus.svelte";

export const traceTexture = (path: string) => Assets.load<Texture>(convertFileSrc(path, "trace"));

export class TraceView {
  readonly sprite = new Sprite({ texture: Texture.EMPTY, anchor: 0.5 });
  private path: string | null = null;
  private trace: Trace | null = null;
  onTextureLoad = () => {};

  sync(trace: Trace | null) {
    const path = trace ? trace.path : null;
    // A missing image is looked for again whenever the trace changes, such as when the builder chooses the same file
    // once the drive it is on is back.
    if (path !== this.path || (traceStatus.missing && trace !== this.trace)) this.load(path);
    this.trace = trace;
    this.sprite.visible = trace !== null && trace.visible;
    if (!trace) return;
    this.sprite.position.set(trace.x, trace.y);
    this.sprite.rotation = trace.rotation;
    this.sprite.scale.set(trace.scale);
    this.sprite.alpha = trace.opacity;
  }

  // A map opened on another machine, or after the image was moved, simply shows no trace; the popup says why.
  private load(path: string | null) {
    this.path = path;
    this.sprite.texture = Texture.EMPTY;
    traceStatus.missing = false;
    if (!path) return;
    traceTexture(path).then(
      (texture) => {
        if (this.path !== path) return;
        this.sprite.texture = texture;
        this.onTextureLoad();
      },
      () => {
        if (this.path === path) traceStatus.missing = true;
      },
    );
  }
}
