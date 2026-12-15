import { BufferImageSource, Color, Geometry, Mesh, Shader } from "pixi.js";
import type { Point } from "$lib/canvas/viewport";
import type { Rect } from "$lib/edit/box";
import type { Light, LightShape } from "$lib/map/document";
import type { Segment } from "$lib/walls/walls";
import { blockersWithin, shadowEdges } from "./blockers";
import { edgeSegments, edgeSweep } from "./edge";
import { lightBounds } from "./light";

const SHAPES: Record<LightShape, number> = { circle: 0, line: 1, cone: 2, gradient: 3, edge: 4 };
// Blockers, or an edge's drawn line, are packed one per texel, wrapping onto a new row after this many, to stay inside texture size limits.
const BLOCKER_ROW = 1024;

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
uniform vec2 uSweep;
uniform float uIntensity;
uniform vec3 uLightColor;
uniform float uBlockerCount;
uniform sampler2D uBlockers;

// distance is 0 at the source and 1 at the edge; softness is the share of that run spent fading.
float fade(float distance) {
  return 1.0 - smoothstep(1.0 - max(uSoftness, 0.001), 1.0, distance);
}

float distanceToSegment(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
  return length(p - a - ab * t);
}

float cross2(vec2 a, vec2 b) {
  return a.x * b.y - a.y * b.x;
}

// Whether a blocker crosses the line from the source to this pixel. Crossings within a pixel of the end are left out,
// so the face of a wall toward the light stays lit.
bool blocked(vec2 source) {
  vec2 ray = vPosition - source;
  float rayLength = length(ray);
  int count = int(uBlockerCount);
  for (int i = 0; i < count; i++) {
    vec4 edge = texelFetch(uBlockers, ivec2(i % ${BLOCKER_ROW}, i / ${BLOCKER_ROW}), 0);
    vec2 along = edge.zw - edge.xy;
    float denominator = cross2(ray, along);
    if (abs(denominator) < 0.000001) continue;
    vec2 toEdge = edge.xy - source;
    float t = cross2(toEdge, along) / denominator;
    float u = cross2(toEdge, ray) / denominator;
    if (t > 0.0001 && t * rayLength < rayLength - 1.0 && u >= 0.0 && u <= 1.0) return true;
  }
  return false;
}

// How far along the sweep this pixel lies, from 0 at the edge's line to 1 at the far end, from the nearest stretch of
// line behind it; above 1 where none is. The line's segments stand in the blocker texture.
float swept() {
  float nearest = 2.0;
  int count = int(uBlockerCount);
  for (int i = 0; i < count; i++) {
    vec4 edge = texelFetch(uBlockers, ivec2(i % ${BLOCKER_ROW}, i / ${BLOCKER_ROW}), 0);
    vec2 along = edge.zw - edge.xy;
    float denominator = cross2(uSweep, along);
    if (abs(denominator) < 0.000001) continue;
    vec2 offset = vPosition - edge.xy;
    float share = cross2(offset, along) / denominator;
    float u = cross2(uSweep, offset) / denominator;
    if (share >= 0.0 && share <= 1.0 && u >= 0.0 && u <= 1.0) nearest = min(nearest, share);
  }
  return nearest;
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
  } else if (uShape < 3.5) {
    // Full strength up to the start, fading to nothing at the end.
    strength = 1.0 - smoothstep(0.0, 1.0, dot(offset, end - start) / (reach * reach));
  } else {
    float share = swept();
    strength = share > 1.0 ? 0.0 : fade(share);
  }
  // A line light shines from its nearest point, so a wall beside it shades only what is behind the wall.
  vec2 along = end - start;
  vec2 source = uShape > 0.5 && uShape < 1.5 ? start + along * clamp(dot(offset, along) / max(dot(along, along), 0.0001), 0.0, 1.0) : start;
  // An edge's texture holds its own line rather than blockers, and nothing stops a cliff's shadow anyway.
  if (uShape < 3.5 && strength > 0.0 && blocked(source)) strength = 0.0;
  float amount = strength * uIntensity;
  finalColor = vec4(uLightColor * amount, amount);
}
`;

// Each texel holds one edge's ends as raw numbers, so it is read texel by texel and never filtered or premultiplied;
// WebGL cannot filter float textures without an extension anyway.
function blockerTexture(data: Float32Array, width: number, height: number) {
  return new BufferImageSource({
    resource: data,
    width,
    height,
    format: "rgba32float",
    alphaMode: "no-premultiply-alpha",
    scaleMode: "nearest",
    autoGenerateMipmaps: false,
  });
}

// Drawn into the lighting layer's light map: lights add to it, and shadows multiply it toward their color,
// since premultiplied multiply blending gives dst * (color * amount + 1 - amount).
export class LightMesh {
  readonly mesh: Mesh<Geometry, Shader>;
  private positions = new Float32Array(8);
  private geometry: Geometry;
  private shader: Shader;
  private blockerSource = blockerTexture(new Float32Array(4), 1, 1);
  private blockerData = new Float32Array(0);
  private intensity = 1;
  private brightness = 1;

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
          uSweep: { value: new Float32Array(2), type: "vec2<f32>" },
          uIntensity: { value: 1, type: "f32" },
          uLightColor: { value: new Float32Array(3), type: "vec3<f32>" },
          uBlockerCount: { value: 0, type: "f32" },
        },
        uBlockers: this.blockerSource,
      },
    });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
  }

  // Solids are the outlines of stamps that block light.
  update(light: Light, area: Rect, blockers: Segment[], solids: Point[][]) {
    const bounds = lightBounds(light, area);
    const { x, y, width, height } = bounds;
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
    const sweep = light.shape === "edge" ? edgeSweep(light) : { x: 0, y: 0 };
    uniforms.uSweep = new Float32Array([sweep.x, sweep.y]);
    this.intensity = light.intensity;
    uniforms.uIntensity = light.intensity * this.brightness;
    uniforms.uLightColor = new Float32Array([r, g, b]);
    // Gradients light the whole map, like the sun, so nothing blocks them.
    const local = !light.global && light.shape !== "gradient";
    // A line light shines from its whole length; its middle stands in for it when choosing a solid's far side.
    const source = light.shape === "line" ? { x: (light.x1 + light.x2) / 2, y: (light.y1 + light.y2) / 2 } : { x: light.x1, y: light.y1 };
    const shadows = solids.flatMap((outline) => shadowEdges(outline, source));
    if (light.shape === "edge") this.setBlockers(edgeSegments(light));
    else this.setBlockers(local ? blockersWithin([...blockers, ...shadows], bounds) : []);
  }

  // Scales the light by its flicker and pulse. The scale outlasts later updates, since an edit mid-animation refits every
  // light from the map.
  setBrightness(brightness: number) {
    this.brightness = brightness;
    this.shader.resources.lightUniforms.uniforms.uIntensity = this.intensity * brightness;
  }

  // Uploads only when the blockers change, since the light map is refitted on every edit to the map.
  private setBlockers(segments: Segment[]) {
    this.shader.resources.lightUniforms.uniforms.uBlockerCount = segments.length;
    const data = new Float32Array(segments.flatMap((s) => [s.x1, s.y1, s.x2, s.y2]));
    if (data.length === this.blockerData.length && data.every((v, i) => v === this.blockerData[i])) return;
    this.blockerData = data;
    if (segments.length === 0) return;
    const width = Math.min(segments.length, BLOCKER_ROW);
    const height = Math.ceil(segments.length / BLOCKER_ROW);
    const padded = new Float32Array(width * height * 4);
    padded.set(data);
    const previous = this.blockerSource;
    this.blockerSource = blockerTexture(padded, width, height);
    this.shader.resources.uBlockers = this.blockerSource;
    previous.destroy();
  }

  destroy() {
    this.blockerSource.destroy();
    this.mesh.destroy();
    this.shader.destroy();
    this.geometry.destroy();
  }
}
