import { Color, Geometry, Mesh, Shader } from "pixi.js";
import type { Rect } from "$lib/edit/box";
import type { Light, LightShape } from "$lib/map/document";
import { lightBounds } from "./light";

const SHAPES: Record<LightShape, number> = { circle: 0, line: 1, cone: 2, gradient: 3 };

const vertex = `#version 300 es
in vec2 aPosition;
out vec2 vPosition;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vPosition = aPosition;
}
`;

// Works in map pixels. Strength runs from 1 at the source to 0 at the edge of the light's reach.
const fragment = `#version 300 es
precision highp float;

in vec2 vPosition;
out vec4 finalColor;

uniform vec4 uEnds;
uniform float uShape;
uniform float uWidth;
uniform float uSpread;
uniform float uSoftness;
uniform float uIntensity;
uniform vec3 uLightColor;

// distance is 0 at the source and 1 at the edge; softness is the share of that run spent fading.
float fade(float distance) {
  return 1.0 - smoothstep(1.0 - max(uSoftness, 0.001), 1.0, distance);
}

float distanceToSegment(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
  return length(p - a - ab * t);
}

void main() {
  vec2 start = uEnds.xy;
  vec2 end = uEnds.zw;
  vec2 offset = vPosition - start;
  float reach = max(length(end - start), 0.001);
  float strength;
  if (uShape < 0.5) {
    strength = fade(length(offset) / reach);
  } else if (uShape < 1.5) {
    strength = fade(distanceToSegment(vPosition, start, end) / max(uWidth, 0.001));
  } else if (uShape < 2.5) {
    float halfSpread = uSpread * 0.5;
    float off = length(offset) < 0.001 ? 0.0 : acos(clamp(dot(normalize(offset), (end - start) / reach), -1.0, 1.0));
    float softEdge = min(halfSpread * (1.0 - uSoftness), halfSpread - 0.001);
    strength = fade(length(offset) / reach) * (1.0 - smoothstep(softEdge, halfSpread, off));
  } else {
    // Full strength up to the start, fading to nothing at the end.
    strength = 1.0 - smoothstep(0.0, 1.0, dot(offset, end - start) / (reach * reach));
  }
  float amount = strength * uIntensity;
  finalColor = vec4(uLightColor * amount, amount);
}
`;

// Drawn into the lighting layer's light map: lights add to it, and shadows multiply it toward their color,
// since premultiplied multiply blending gives dst * (color * amount + 1 - amount).
export class LightMesh {
  readonly mesh: Mesh<Geometry, Shader>;
  private positions = new Float32Array(8);
  private geometry: Geometry;
  private shader: Shader;

  constructor() {
    this.geometry = new Geometry({
      attributes: { aPosition: this.positions },
      indexBuffer: [0, 1, 2, 0, 2, 3],
    });
    this.shader = Shader.from({
      gl: { vertex, fragment },
      resources: {
        lightUniforms: {
          uEnds: { value: new Float32Array(4), type: "vec4<f32>" },
          uShape: { value: 0, type: "f32" },
          uWidth: { value: 0, type: "f32" },
          uSpread: { value: 0, type: "f32" },
          uSoftness: { value: 0, type: "f32" },
          uIntensity: { value: 1, type: "f32" },
          uLightColor: { value: new Float32Array(3), type: "vec3<f32>" },
        },
      },
    });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
  }

  update(light: Light, area: Rect) {
    const { x, y, width, height } = lightBounds(light, area);
    this.positions.set([x, y, x + width, y, x + width, y + height, x, y + height]);
    this.geometry.getBuffer("aPosition").update();
    this.mesh.blendMode = light.shadow ? "multiply" : "add";

    const [r, g, b] = new Color(light.color).toArray();
    const uniforms = this.shader.resources.lightUniforms.uniforms;
    uniforms.uEnds = new Float32Array([light.x1, light.y1, light.x2, light.y2]);
    uniforms.uShape = SHAPES[light.shape];
    uniforms.uWidth = light.width;
    uniforms.uSpread = (light.spread * Math.PI) / 180;
    uniforms.uSoftness = light.softness;
    uniforms.uIntensity = light.intensity;
    uniforms.uLightColor = new Float32Array([r, g, b]);
  }

  destroy() {
    this.mesh.destroy();
    this.shader.destroy();
    this.geometry.destroy();
  }
}
