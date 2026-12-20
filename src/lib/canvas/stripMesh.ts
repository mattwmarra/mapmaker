import { Geometry, Mesh, Shader, Texture, type DestroyOptions } from "pixi.js";
import type { Strip } from "./strip";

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

// One length of art along a strip, repeating every `repeat` map pixels and as opaque as alpha says at each pair.
export interface StripArt {
  strip: Strip;
  alpha: number[];
  repeat: number;
}

// Art repeated along strips of triangles that follow lines, bending round their corners, with the top of the art along
// each strip's left edge. Hidden until it has a strip to draw.
export class StripMesh extends Mesh<Geometry, Shader> {
  constructor() {
    const empty = Texture.EMPTY.source;
    const shader = Shader.from({ gl: { vertex, fragment }, resources: { uTexture: empty, uSampler: empty.style } });
    const geometry = new Geometry({ attributes: { aPosition: new Float32Array(0) } });
    super({ geometry, shader, visible: false });
  }

  show(texture: Texture, strips: StripArt[]) {
    this.visible = strips.some(({ strip }) => strip.left.length > 1);
    texture.source.style.addressModeU = "repeat";
    // The style may already be in use, such as by a stamp of the same image, so it is told to rebind.
    texture.source.style.update();
    this.shader!.resources.uTexture = texture.source;
    this.shader!.resources.uSampler = texture.source.style;
    this.texture = texture;

    const positions: number[] = [];
    const uvs: number[] = [];
    const alphas: number[] = [];
    const indices: number[] = [];
    for (const { strip, alpha, repeat } of strips) {
      const first = positions.length / 2;
      strip.left.forEach((l, i) => {
        positions.push(l.x, l.y, strip.right[i].x, strip.right[i].y);
        uvs.push(strip.along[i] / repeat, 0, strip.along[i] / repeat, 1);
        alphas.push(alpha[i], alpha[i]);
        if (i === 0) return;
        const at = first + (i - 1) * 2;
        indices.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
      });
    }
    const previous = this.geometry;
    this.geometry = new Geometry({
      attributes: {
        aPosition: { buffer: new Float32Array(positions), format: "float32x2" },
        aUV: { buffer: new Float32Array(uvs), format: "float32x2" },
        aAlpha: { buffer: new Float32Array(alphas), format: "float32" },
      },
      indexBuffer: new Uint32Array(indices),
    });
    previous.destroy(true);
  }

  // A mesh leaves its geometry and shader alone when destroyed, since others may share them. These are its own.
  destroy(options?: DestroyOptions) {
    const { geometry, shader } = this;
    super.destroy(options);
    geometry.destroy(true);
    shader?.destroy();
  }
}
