import { Color, Geometry, Mesh, Shader } from "pixi.js";
import type { GridStyle, MapDocument } from "$lib/map/document";

const STYLES: Record<GridStyle, number> = { solid: 0, dashed: 1, dotted: 2 };

// Pixi compiles as GLSL ES 3.0, which has fwidth built in, only when the source declares that version.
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

// Works in map pixels; fwidth gives map pixels per screen pixel, which keeps edges soft by exactly one screen pixel.
const fragment = `#version 300 es
precision highp float;

in vec2 vPosition;
out vec4 finalColor;

uniform float uCellSize;
uniform float uWeight;
uniform float uSpacing;
uniform float uStyle;
// Not uColor: Pixi's mesh pipe binds its own uColor for the mesh tint, which would replace ours.
uniform vec4 uLineColor;

float distanceToLine(float coord) {
  return abs(coord - uCellSize * floor(coord / uCellSize + 0.5));
}

// Dashes and dots are centered on each grid intersection, so corners always read as joined.
float alongPattern(float along) {
  return abs(mod(along + uSpacing * 0.5, uSpacing) - uSpacing * 0.5);
}

float coverage(float across, float along, float pixel) {
  float halfWeight = max(uWeight, pixel) * 0.5;
  if (uStyle > 1.5) {
    float d = length(vec2(across, alongPattern(along)));
    return 1.0 - smoothstep(halfWeight - pixel * 0.5, halfWeight + pixel * 0.5, d);
  }
  float line = 1.0 - smoothstep(halfWeight - pixel * 0.5, halfWeight + pixel * 0.5, across);
  if (uStyle > 0.5) {
    float quarter = uSpacing * 0.25;
    line *= 1.0 - smoothstep(quarter - pixel * 0.5, quarter + pixel * 0.5, alongPattern(along));
  }
  return line;
}

void main() {
  vec2 pixel = fwidth(vPosition);
  float vertical = coverage(distanceToLine(vPosition.x), vPosition.y, pixel.x);
  float horizontal = coverage(distanceToLine(vPosition.y), vPosition.x, pixel.y);
  // Squares smaller than a few screen pixels would only make moire, so the grid fades out first.
  float legible = smoothstep(3.0, 8.0, uCellSize / max(pixel.x, pixel.y));
  float alpha = max(vertical, horizontal) * uLineColor.a * legible;
  finalColor = vec4(uLineColor.rgb * alpha, alpha);
}
`;

export class GridOverlay {
  readonly mesh: Mesh<Geometry, Shader>;
  private positions = new Float32Array(8);
  private geometry: Geometry;
  private shader: Shader;
  private uniforms = {
    uCellSize: { value: 256, type: "f32" },
    uWeight: { value: 3, type: "f32" },
    uSpacing: { value: 32, type: "f32" },
    uStyle: { value: 0, type: "f32" },
    uLineColor: { value: new Float32Array(4), type: "vec4<f32>" },
  };

  constructor() {
    this.geometry = new Geometry({
      attributes: { aPosition: this.positions },
      indexBuffer: [0, 1, 2, 0, 2, 3],
    });
    this.shader = Shader.from({ gl: { vertex, fragment }, resources: { gridUniforms: this.uniforms } });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
  }

  update(map: MapDocument) {
    const { grid } = map;
    this.mesh.visible = grid.visible;
    this.positions.set([0, 0, map.width, 0, map.width, map.height, 0, map.height]);
    this.geometry.getBuffer("aPosition").update();

    const [r, g, b] = new Color(grid.color).toArray();
    const uniforms = this.shader.resources.gridUniforms.uniforms;
    uniforms.uCellSize = map.cellSize;
    uniforms.uWeight = grid.weight;
    uniforms.uSpacing = grid.spacing;
    uniforms.uStyle = STYLES[grid.style];
    uniforms.uLineColor = new Float32Array([r, g, b, grid.opacity]);
  }
}
