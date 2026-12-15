import { BufferImageSource, Color, Container, Geometry, Graphics, Mesh, Shader, Texture } from "pixi.js";
import { ItemViews } from "$lib/canvas/itemViews";
import type { TextureLoads } from "$lib/canvas/textureLoads";
import type { MapDocument, WaterBody, WaterLayer } from "$lib/map/document";
import { shoreDistances } from "./shore";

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

// Works in map pixels, with the noise measured in squares so ripples keep their size on any map. Nothing moves with
// time, so the canvas and an export show the same water. A pattern takes the place of the shore and deep colors, tiled
// from the map's corner like a floor's, and foam and ripples still play over it.
const fragment = `#version 300 es
precision highp float;

in vec2 vPosition;
out vec4 finalColor;

uniform sampler2D uShoreDistances;
uniform vec4 uGrid;
uniform float uShore;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform float uFoam;
uniform float uRipples;
uniform float uCellSize;
uniform vec4 uColor;
uniform float uTextured;
uniform vec2 uTile;
uniform sampler2D uPattern;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float top = mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x);
  float bottom = mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x);
  return mix(top, bottom, u.y);
}

// Thin bright threads where warped noise crosses its middle, like light bent by a rippling surface onto the bed.
float caustics(vec2 p) {
  vec2 warp = vec2(noise(p * 0.6), noise(p * 0.6 + 19.7));
  float ridge = 1.0 - abs(noise(p + warp * 1.8) * 2.0 - 1.0);
  return pow(ridge, 8.0);
}

void main() {
  float fromShore = texture(uShoreDistances, (vPosition - uGrid.xy) / uGrid.zw).r * uShore;
  vec2 squares = vPosition / uCellSize;
  float depth = smoothstep(0.0, uShore, fromShore);
  vec3 color = mix(uShallow, uDeep, depth);
  vec3 shallow = uShallow;
  if (uTextured > 0.5) {
    color = texture(uPattern, vPosition / uTile).rgb;
    shallow = color;
  }
  if (uRipples > 0.5) color += caustics(squares * 2.5) * mix(0.2, 0.06, depth);
  if (uFoam > 0.5) {
    float reach = min(0.15 * uCellSize, 0.5 * uShore);
    // Noise breaks the line up, the way foam gathers in patches rather than a ruled edge.
    float broken = (noise(squares * 6.0) - 0.5) * reach;
    float foam = 1.0 - smoothstep(0.2 * reach, reach, fromShore + broken);
    color = mix(color, mix(shallow, vec3(1.0), 0.75), foam * 0.8);
  }
  finalColor = vec4(color, 1.0) * uColor;
}
`;

// Each texel holds one sample's distance as a share of the shore's width, filtered between samples so the slope from
// shallow to deep stays smooth however far the map is zoomed.
function distanceTexture(data: Uint8Array, width: number, height: number) {
  return new BufferImageSource({
    resource: data,
    width,
    height,
    format: "rgba8unorm",
    alphaMode: "no-premultiply-alpha",
    scaleMode: "linear",
    autoGenerateMipmaps: false,
  });
}

const rgb = (color: string) => new Float32Array(new Color(color).toArray().slice(0, 3));

// One body of water: a shader over a coarse grid of distances to its shore, cut to the body's own outline, which stays
// crisp where the grid alone would round it off.
export class WaterView {
  readonly container = new Container();
  drawn: WaterBody | null = null;
  private outline = new Graphics();
  private patternAsset: string | null = null;
  private positions = new Float32Array(8);
  private geometry = new Geometry({ attributes: { aPosition: this.positions }, indexBuffer: [0, 1, 2, 0, 2, 3] });
  private distances = distanceTexture(new Uint8Array(4), 1, 1);
  private shader = Shader.from({
    gl: { vertex, fragment },
    resources: {
      waterUniforms: {
        uGrid: { value: new Float32Array(4), type: "vec4<f32>" },
        uShore: { value: 1, type: "f32" },
        uDeep: { value: new Float32Array(3), type: "vec3<f32>" },
        uShallow: { value: new Float32Array(3), type: "vec3<f32>" },
        uFoam: { value: 0, type: "f32" },
        uRipples: { value: 0, type: "f32" },
        uCellSize: { value: 1, type: "f32" },
        uTextured: { value: 0, type: "f32" },
        uTile: { value: new Float32Array([1, 1]), type: "vec2<f32>" },
      },
      uShoreDistances: this.distances,
      uPattern: Texture.WHITE.source,
    },
  });
  private mesh = new Mesh({ geometry: this.geometry, shader: this.shader });

  constructor() {
    this.container.addChild(this.mesh, this.outline);
    this.container.mask = this.outline;
  }

  async draw(body: WaterBody, map: MapDocument, load: (asset: string) => Promise<Texture>) {
    this.drawn = body;
    const grid = shoreDistances(body.shape, map, body.shore);
    const width = grid.columns * grid.step;
    const height = grid.rows * grid.step;
    this.positions.set([grid.x, grid.y, grid.x + width, grid.y, grid.x + width, grid.y + height, grid.x, grid.y + height]);
    this.geometry.getBuffer("aPosition").update();

    const texels = new Uint8Array(grid.distances.length * 4);
    grid.distances.forEach((d, i) => {
      texels[i * 4] = Math.round(Math.min(d / body.shore, 1) * 255);
      texels[i * 4 + 3] = 255;
    });
    const previous = this.distances;
    this.distances = distanceTexture(texels, grid.columns, grid.rows);
    this.shader.resources.uShoreDistances = this.distances;
    previous.destroy();

    const uniforms = this.shader.resources.waterUniforms.uniforms;
    uniforms.uGrid = new Float32Array([grid.x, grid.y, width, height]);
    uniforms.uShore = body.shore;
    uniforms.uDeep = rgb(body.deep);
    uniforms.uShallow = rgb(body.shallow);
    uniforms.uFoam = body.foam ? 1 : 0;
    uniforms.uRipples = body.ripples ? 1 : 0;
    uniforms.uCellSize = map.cellSize;

    this.outline.clear();
    for (const [outline, ...holes] of body.shape) {
      this.outline.poly(outline.flat()).fill(0xffffff);
      for (const hole of holes) this.outline.poly(hole.flat()).cut();
    }

    if (!body.pattern) {
      uniforms.uTextured = 0;
      this.mesh.visible = true;
      return;
    }
    const { asset, scale } = body.pattern;
    // Hidden until a new pattern arrives rather than flashing the colors, while a stroke in the same pattern redraws
    // with no gap.
    if (asset !== this.patternAsset) this.mesh.visible = false;
    const texture = await load(asset);
    if (this.drawn !== body || this.container.destroyed) return;
    if (asset !== this.patternAsset) {
      texture.source.style.addressMode = "repeat";
      this.shader.resources.uPattern = texture.source;
      this.patternAsset = asset;
    }
    uniforms.uTile = new Float32Array([texture.width * scale, texture.height * scale]);
    uniforms.uTextured = 1;
    this.mesh.visible = true;
  }

  destroy() {
    this.distances.destroy();
    this.container.destroy({ children: true });
    this.shader.destroy();
    this.geometry.destroy();
  }
}

export class WaterBodies {
  private views = new ItemViews<WaterView>();

  constructor(private loads: TextureLoads) {}

  sync(container: Container, layer: WaterLayer, map: MapDocument) {
    layer.bodies.forEach((body, index) => {
      const view = this.views.take(body.id, () => new WaterView());
      if (view.drawn !== body) this.loads.track(view.draw(body, map, this.loads.image));
      if (view.container.parent !== container) container.addChild(view.container);
      view.container.zIndex = index;
    });
  }

  dropUntaken() {
    this.views.dropUntaken();
  }
}
