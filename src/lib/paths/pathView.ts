import { Container, Geometry, Mesh, Shader, Texture } from "pixi.js";
import { ItemViews } from "$lib/canvas/itemViews";
import type { TextureLoads } from "$lib/canvas/textureLoads";
import type { Path, PathLayer } from "$lib/map/document";
import { pathStrip, repeatLength } from "./path";

const vertex = `#version 300 es
in vec2 aPosition;
in vec2 aUV;
in float aAlpha;
out vec2 vUV;
out float vAlpha;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
  vAlpha = aAlpha;
}
`;

// The art is premultiplied, so fading it scales every channel. uColor carries the layer's alpha and blending.
const fragment = `#version 300 es
precision highp float;

in vec2 vUV;
in float vAlpha;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uColor;

void main() {
  finalColor = texture(uTexture, vUV) * vAlpha * uColor;
}
`;

// One path: its art repeated along a triangle strip that follows the path's line. The art runs along the path left to
// right, the way DungeonDraft lays out path images, with its top along the path's left edge, so a path drawn rightward
// shows its art the right way up.
export class PathView {
  readonly mesh: Mesh<Geometry, Shader>;
  drawn: Path | null = null;
  private shader: Shader;

  // Hidden until its art has loaded and it has a strip to draw.
  constructor() {
    const empty = Texture.EMPTY.source;
    this.shader = Shader.from({ gl: { vertex, fragment }, resources: { uTexture: empty, uSampler: empty.style } });
    const geometry = new Geometry({ attributes: { aPosition: new Float32Array(0) } });
    this.mesh = new Mesh({ geometry, shader: this.shader, visible: false });
  }

  async draw(path: Path, load: (asset: string) => Promise<Texture>) {
    this.drawn = path;
    const texture = await load(path.asset);
    // A later edit may have replaced the path while its art was loading.
    if (this.drawn !== path || this.mesh.destroyed) return;
    const { left, right, along, alpha, length } = pathStrip(path);
    this.mesh.visible = left.length > 1;
    texture.source.style.addressModeU = "repeat";
    // The style may already be in use, such as by a stamp of the same image, so it is told to rebind.
    texture.source.style.update();
    this.shader.resources.uTexture = texture.source;
    this.shader.resources.uSampler = texture.source.style;
    this.mesh.texture = texture;

    const repeat = repeatLength(path, length, texture);
    const positions = left.flatMap((l, i) => [l.x, l.y, right[i].x, right[i].y]);
    const uvs = along.flatMap((d) => [d / repeat, 0, d / repeat, 1]);
    const alphas = alpha.flatMap((a) => [a, a]);
    const indices = along.slice(1).flatMap((_, i) => {
      const at = i * 2;
      return [at, at + 1, at + 2, at + 1, at + 3, at + 2];
    });
    const previous = this.mesh.geometry;
    this.mesh.geometry = new Geometry({
      attributes: {
        aPosition: { buffer: new Float32Array(positions), format: "float32x2" },
        aUV: { buffer: new Float32Array(uvs), format: "float32x2" },
        aAlpha: { buffer: new Float32Array(alphas), format: "float32" },
      },
      indexBuffer: new Uint32Array(indices),
    });
    previous.destroy(true);
  }

  destroy() {
    this.mesh.geometry.destroy(true);
    this.mesh.destroy();
    this.shader.destroy();
  }
}

export class PathLines {
  private views = new ItemViews<PathView>();

  constructor(private loads: TextureLoads) {}

  sync(container: Container, layer: PathLayer) {
    layer.paths.forEach((path, index) => {
      const view = this.views.take(path.id, () => new PathView());
      if (view.drawn !== path) this.loads.track(view.draw(path, this.loads.image));
      if (view.mesh.parent !== container) container.addChild(view.mesh);
      view.mesh.zIndex = index;
    });
  }

  dropUntaken() {
    this.views.dropUntaken();
  }
}
