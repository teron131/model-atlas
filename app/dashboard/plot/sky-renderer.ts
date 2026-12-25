/**
 * Draws a chart's stars in the hero's light, to add over whatever lies behind them: the section's horizon, the planet, or a panel.
 * Geometry arrives in the chart's SVG coordinates: CSS pixels, y down.
 * It also renders a plotted star alone as a still image, for marks no sky draws.
 */

import { clamp01 } from "../../../src/model-atlas/math-utils";
import { mix } from "../shared/motion";
import {
  easeShare,
  FOCUS_EASE,
  FRONTIER_SPRITE,
  hashUnit,
  PAGE_LIGHT_GLSL,
  skyPixelRatio,
  skyTint,
  STAR_FRAGMENT,
  STAR_SPRITE,
  TWINKLE_GLSL,
} from "../shared/sky-light";
import type { PlotBounds, ScreenPoint } from "./geometry";
import {
  changesView,
  createTravel,
  fitCanvas,
  linkProgram,
  packedLength,
  type SkyProgram,
} from "./sky-layer";

export type SkyStarRole = "star" | "frontier" | "leader";

export type SkyPlotStar = {
  key: string;
  x: number;
  y: number;
  /** Provider chart colour; a theme-dependent colour takes the sky's ink. */
  color: string;
  /** Frontier stars carry rays; the leader is the frontier's brightest. */
  role: SkyStarRole;
  /** Brightness the chart sets from 0 to 1, such as evidence support or a muted variant. */
  glow: number;
  /** Size multiplier, such as a replay's arrival swell. */
  scale?: number;
};

export type SkyPlotScene = {
  width: number;
  height: number;
  bounds: PlotBounds;
  /** Lets plain stars grow and brighten with height, for a plot whose stars stand at heights over a horizon; without it they all shine alike, for a chart whose rows are a table's. */
  altitude: boolean;
  stars: readonly SkyPlotStar[];
  /** Names what the stars' places measure. When it changes, each star flies from its old place to its new one; any other move, such as a resize or a pan, is immediate. `null` where a line drawn to a star would come apart from it in flight. */
  view: string | null;
  /** Key of the star being explored, which flares. */
  flare: string | null;
  /** Stars a chart's find field located, each with the `performance.now()` it was located at, from which it flares out once and fades. */
  found: readonly { key: string; at: number }[];
  /** Phone plots draw stars and flares smaller. */
  compact: boolean;
};

/** A star's share of light while another model holds the chart's focus, matching the opacity its SVG mark keeps. */
export const MUTED_STAR_GLOW = 0.34;
/** The same share for a star on a lit edge, whose light would swallow a fainter one. */
export const MUTED_EDGE_STAR_GLOW = 2 * MUTED_STAR_GLOW;

// Sizes in CSS pixels on the hero's scale, where a sprite spans STAR_SPRITE times its size and a frontier sprite FRONTIER_SPRITE times.
// The lowest stars stay large enough to find and point at, not only to see.
const STAR_SIZE = { low: 9.2, high: 10.6 };
const FRONTIER_SIZE = 9.2;
const LEADER_SIZE = 11.6;
const COMPACT_SIZE = 0.8;
// Plain stars brighten with height; frontier stars and the leader outshine the rim they sit on.
const STAR_GLOW = { low: 0.9, high: 1, frontier: 1.05, leader: 1.3 };
// A crowded plot's plain stars would blur into a haze at full light, so they dim with the square root of how much closer they sit than one per `spacing` square CSS pixels, down to `floor`; a desktop Pareto plot keeps full light, and frontier stars always do.
const CROWD = { spacing: 3000, floor: 0.5 };
// A chart is read among text and other panels, so its stars keep only this share of their colours' saturation, calmer than the hero's sky.
const SATURATION = 0.75;
// A chart's frontier rays end at this share of their sprite, shorter than the hero's, so a frontier star reads as one without its rays crossing its neighbours and their names.
const RAY_REACH = 0.55;
// An explored star's flare, whatever the star's role, spans as far as a frontier star's own rays, so pointing at a star never reaches further across its neighbours and their names than the frontier already does.
const FLARE_SPAN = FRONTIER_SIZE * FRONTIER_SPRITE * RAY_REACH;
/** Radius in CSS pixels of a frontier star's bright centre at full light, excluding its rays. */
export const FRONTIER_BODY_RADIUS = FRONTIER_SIZE * STAR_SPRITE * 0.125;
// A located star's flare opens at `1 + reach` times an explored flare's size and `1 + light` times its light, fading out over `ms`: long enough to catch the eye in a dense field, short enough to be over before the reader starts reading.
const FOUND_FLARE = { reach: 2.4, light: 0.6, ms: 900 };
// Stars come out at random moments over this share of the dawn, each up from a glimmer that already shows where it stands.
const IGNITION = { spread: 0.56, rise: 0.16, glimmer: 0.2 };
const HEADER = `
precision highp float;
#define CHART_STARS
#define STAR_SPRITE ${STAR_SPRITE.toFixed(1)}
#define FRONTIER_SPRITE ${FRONTIER_SPRITE.toFixed(1)}
`;

const STAR_VERTEX = /* glsl */ `
uniform vec2 viewport;
uniform float pixelRatio;
uniform float time;
uniform float dawn;
uniform float travel;
attribute vec2 point;
attribute vec2 origin;
attribute float known;
attribute vec3 tint;
attribute float size;
attribute float seed;
attribute float frontier;
attribute float glow;
varying vec3 vTint;
varying float vSize;
varying float vGlow;
varying float vFlash;
varying float vFrontier;
varying float vRays;
varying float vSeed;
${TWINKLE_GLSL}
void main() {
  vec2 at = mix(origin, point, travel);
  gl_Position = vec4(at.x / viewport.x * 2.0 - 1.0, 1.0 - at.y / viewport.y * 2.0, 0.0, 1.0);
  gl_PointSize = size * pixelRatio * mix(STAR_SPRITE, FRONTIER_SPRITE, frontier);
  float lit = dawn - fract(seed * 61.0) * ${IGNITION.spread.toFixed(2)};
  float risen = mix(${IGNITION.glimmer.toFixed(2)}, 1.0, smoothstep(0.0, ${IGNITION.rise.toFixed(2)}, lit));
  vTint = tint;
  vSize = gl_PointSize;
  vGlow = glow * twinkle(seed) * risen * mix(travel, 1.0, known);
  vFlash = step(0.0, lit) * exp(-max(lit, 0.0) * 14.0) * (1.0 - dawn);
  vFrontier = frontier;
  vRays = ${RAY_REACH.toFixed(2)};
  vSeed = seed;
}
`;

const FLARE_VERTEX = /* glsl */ `
uniform vec2 viewport;
uniform float pixelRatio;
uniform vec2 focus;
uniform float flareSize;
uniform float flare;
varying float vGlow;
void main() {
  gl_Position = vec4(focus.x / viewport.x * 2.0 - 1.0, 1.0 - focus.y / viewport.y * 2.0, 0.0, 1.0);
  gl_PointSize = flareSize * pixelRatio;
  vGlow = flare;
}
`;

// Chart stars keep a separate flare so a search can light a whole trace at once.
const FLARE_FRAGMENT = /* glsl */ `
uniform vec3 flareTint;
varying float vGlow;
${PAGE_LIGHT_GLSL}
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float radius = length(p) * 2.0;
  float halo = exp(-radius * 7.0) * 0.3;
  float rays = (exp(-abs(p.x) * 150.0) + exp(-abs(p.y) * 150.0)) * pow(max(1.0 - radius, 0.0), 1.6);
  vec3 light = mix(vec3(0.84, 0.88, 1.0), flareTint, 0.35);
  light *= (halo + rays * 0.8) * smoothstep(1.0, 0.6, radius) * vGlow;
  gl_FragColor = pageLight(light);
}
`;

const STARS = { header: HEADER, vertex: STAR_VERTEX, fragment: STAR_FRAGMENT };
const STAR_ATTRIBUTES = [
  ["point", 2],
  ["origin", 2],
  ["known", 1],
  ["tint", 3],
  ["size", 1],
  ["seed", 1],
  ["frontier", 1],
  ["glow", 1],
] as const;
const STAR_STRIDE = packedLength(STAR_ATTRIBUTES);
/** What the pointer changes in a star, each under the name of its attribute. */
type StarLight = { size: number; frontier: number; glow: number };
const LIGHT_FIELDS = ["size", "frontier", "glow"] as const;
const LIGHT_OFFSETS = LIGHT_FIELDS.map((field) =>
  packedLength(
    STAR_ATTRIBUTES.slice(
      0,
      STAR_ATTRIBUTES.findIndex(([name]) => name === field),
    ),
  ),
);
// A light this near its goal takes it.
const LIGHT_SETTLED = 0.01;

/**
 * Compile the stars for `canvas`, or return null where WebGL cannot run.
 * `setScene` sizes the canvas and uploads the chart; `draw` renders one frame, easing the flare, each star's light, and any flight to a new view over `elapsed` seconds (Infinity snaps them), and reports whether any is still settling.
 */
export function createSkyRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
  });
  if (gl == null) return null;
  const stars = linkProgram(gl, STARS);
  const flares = linkProgram(gl, {
    header: HEADER,
    vertex: FLARE_VERTEX,
    fragment: FLARE_FRAGMENT,
  });
  const starBuffer = gl.createBuffer();

  let scene: SkyPlotScene | null = null;
  let pixelRatio = 1;
  let data = new Float32Array();
  // Each star's light as drawn and as the scene asks for it, in the buffer's order.
  let lights: { key: string; shown: StarLight; goal: StarLight }[] = [];
  const flare = { value: 0, target: null as SkyPlotStar | null, shown: null as SkyPlotStar | null };
  let found: { star: SkyPlotStar; at: number }[] = [];
  const travel = createTravel();
  // Where each star of the last view stood when this one replaced it.
  let origins: ReadonlyMap<string, ScreenPoint> = new Map();

  /** Moves each star's light `share` of the way to its goal, and reports whether any has further to go. */
  const relight = (share: number) => {
    let moved = false;
    let settling = false;
    lights.forEach(({ shown, goal }, index) => {
      LIGHT_FIELDS.forEach((field, at) => {
        const gap = goal[field] - shown[field];
        if (gap === 0) return;
        const left = gap * (1 - share);
        shown[field] = Math.abs(left) < LIGHT_SETTLED ? goal[field] : goal[field] - left;
        data[index * STAR_STRIDE + LIGHT_OFFSETS[at]!] = shown[field];
        moved = true;
        settling ||= shown[field] !== goal[field];
      });
    });
    if (moved) {
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    }
    return settling;
  };

  return {
    context: gl,
    setScene(next: SkyPlotScene, nextPixelRatio: number) {
      const first = scene == null;
      if (scene != null && changesView(scene, next)) {
        const share = travel.share();
        origins = new Map(
          scene.stars.map(({ key, x, y }) => {
            const from = origins.get(key);
            return [key, { x: mix(from?.x, x, share), y: mix(from?.y, y, share) }];
          }),
        );
        travel.start();
      }
      scene = next;
      pixelRatio = nextPixelRatio;
      fitCanvas(canvas, next, pixelRatio);
      const { bounds, compact } = next;
      const sizeScale = compact ? COMPACT_SIZE : 1;
      const crowd = starCrowd(next);
      const before = new Map(lights.map(({ key, shown }) => [key, shown]));
      lights = [];
      data = new Float32Array(next.stars.length * STAR_STRIDE);
      // Frontier stars draw last so their rays lie over their neighbours.
      [...next.stars]
        .sort((left, right) => Number(left.role !== "star") - Number(right.role !== "star"))
        .forEach((star, index) => {
          const altitude = next.altitude
            ? clamp01((bounds.bottom - star.y) / (bounds.bottom - bounds.top))
            : 1;
          const size =
            star.role === "leader"
              ? LEADER_SIZE
              : star.role === "frontier"
                ? FRONTIER_SIZE
                : STAR_SIZE.low + (STAR_SIZE.high - STAR_SIZE.low) * altitude ** 1.5;
          const glow =
            star.role === "leader"
              ? STAR_GLOW.leader
              : star.role === "frontier"
                ? STAR_GLOW.frontier
                : (STAR_GLOW.low + (STAR_GLOW.high - STAR_GLOW.low) * altitude) * crowd;
          const goal = {
            size: size * sizeScale * (star.scale ?? 1),
            frontier: star.role === "star" ? 0 : 1,
            glow: glow * star.glow,
          };
          // A star that joins a chart on show comes up from dark.
          const shown = before.get(star.key) ?? (first ? goal : { ...goal, glow: 0 });
          lights.push({ key: star.key, shown: { ...shown }, goal });
          const origin = travel.share() < 1 ? origins.get(star.key) : star;
          data.set(
            [
              star.x,
              star.y,
              origin?.x ?? star.x,
              origin?.y ?? star.y,
              origin == null ? 0 : 1,
              ...starTint(star.color),
              shown.size,
              hashUnit(star.key),
              shown.frontier,
              shown.glow,
            ],
            index * STAR_STRIDE,
          );
        });
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      flare.target =
        next.flare == null ? null : (next.stars.find((star) => star.key === next.flare) ?? null);
      if (flare.target != null) flare.shown = flare.target;
      found = next.found.flatMap(({ key, at }) => {
        const star = next.stars.find((candidate) => candidate.key === key);
        return star == null ? [] : [{ star, at }];
      });
    },
    draw(time: number, elapsed: number, dawn: number): boolean {
      if (scene == null) return false;
      const { width, height, compact } = scene;
      const travelling = travel.advance(elapsed);
      const focusShare = easeShare(elapsed, FOCUS_EASE);
      const relighting = relight(focusShare);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(stars.program);
      const s = stars.uniform;
      gl.uniform2f(s("viewport"), width, height);
      gl.uniform1f(s("pixelRatio"), pixelRatio);
      gl.uniform1f(s("time"), time);
      gl.uniform1f(s("dawn"), dawn);
      gl.uniform1f(s("travel"), travel.share());
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer);
      stars.readBuffer(STAR_ATTRIBUTES);
      gl.drawArrays(gl.POINTS, 0, lights.length);

      gl.useProgram(flares.program);
      const f = flares.uniform;
      gl.uniform2f(f("viewport"), width, height);
      gl.uniform1f(f("pixelRatio"), pixelRatio);
      const drawFlare = (star: SkyPlotStar, swell: number, light: number) => {
        gl.uniform2f(f("focus"), star.x, star.y);
        gl.uniform1f(f("flareSize"), FLARE_SPAN * (compact ? COMPACT_SIZE : 1) * swell);
        gl.uniform3f(f("flareTint"), ...starTint(star.color));
        gl.uniform1f(f("flare"), light);
        gl.drawArrays(gl.POINTS, 0, 1);
      };
      // The flare eases toward its star and fades out where that star last stood.
      flare.value += ((flare.target == null ? 0 : 1) - flare.value) * focusShare;
      if (flare.shown != null && flare.value > 0.002) drawFlare(flare.shown, 1, flare.value);
      // A snapped frame, as under reduced motion, skips the located stars' flares.
      const now = performance.now();
      let bursting = false;
      for (const { star, at } of elapsed === Infinity ? [] : found) {
        const burst = Math.max(0, 1 - (now - at) / FOUND_FLARE.ms) ** 2;
        if (burst <= 0) continue;
        bursting = true;
        drawFlare(star, 1 + FOUND_FLARE.reach * burst, (1 + FOUND_FLARE.light) * burst);
      }
      return (
        travelling ||
        relighting ||
        bursting ||
        Math.abs((flare.target == null ? 0 : 1) - flare.value) > 0.002
      );
    },
    dispose() {
      gl.deleteBuffer(starBuffer);
      for (const { program } of [stars, flares]) gl.deleteProgram(program);
    },
  };
}

// A role's star drawn alone as a still image, at the light it has in a plot: a plain star as the plot's highest, frontier stars and the leader as plotted.
const STILL_STAR: Record<SkyStarRole, { size: number; glow: number }> = {
  star: { size: STAR_SIZE.high, glow: STAR_GLOW.high },
  frontier: { size: FRONTIER_SIZE, glow: STAR_GLOW.frontier },
  leader: { size: LEADER_SIZE, glow: STAR_GLOW.leader },
};
const stillImages = new Map<string, string | null>();
let still:
  | {
      canvas: HTMLCanvasElement;
      gl: WebGLRenderingContext;
      stars: SkyProgram;
      buffer: WebGLBuffer;
    }
  | null
  | undefined;

/** CSS pixels a still star image spans, its rays included. */
export function stillStarSpan(role: SkyStarRole): number {
  return STILL_STAR[role].size * (role === "star" ? STAR_SPRITE : FRONTIER_SPRITE);
}

/**
 * A plotted star as a still image, for an HTML mark that stands for a model outside the plots and for the Bars view's many small panels, so the mark is the plots' own star: their shader, tint, size, and light.
 * Images are cached by role and colour; null where WebGL cannot run.
 */
export function stillStarImage(color: string, role: SkyStarRole): string | null {
  const key = `${role} ${color}`;
  const cached = stillImages.get(key);
  if (cached !== undefined) return cached;
  if (still === undefined) {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl", { antialias: false });
    still =
      gl == null
        ? null
        : {
            canvas,
            gl,
            stars: linkProgram(gl, STARS),
            buffer: gl.createBuffer()!,
          };
  }
  if (still == null) {
    stillImages.set(key, null);
    return null;
  }
  const { canvas, gl, stars, buffer } = still;
  const span = stillStarSpan(role);
  const pixelRatio = skyPixelRatio("chart");
  const pixels = Math.ceil(span * pixelRatio);
  canvas.width = pixels;
  canvas.height = pixels;
  gl.viewport(0, 0, pixels, pixels);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.useProgram(stars.program);
  gl.uniform2f(stars.uniform("viewport"), span, span);
  gl.uniform1f(stars.uniform("pixelRatio"), pixelRatio);
  gl.uniform1f(stars.uniform("time"), 0);
  gl.uniform1f(stars.uniform("dawn"), 1);
  gl.uniform1f(stars.uniform("travel"), 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const { size, glow } = STILL_STAR[role];
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([
      span / 2,
      span / 2,
      span / 2,
      span / 2,
      1,
      ...starTint(color),
      size,
      0,
      role === "star" ? 0 : 1,
      glow,
    ]),
    gl.STATIC_DRAW,
  );
  stars.readBuffer(STAR_ATTRIBUTES);
  gl.drawArrays(gl.POINTS, 0, 1);
  const url = canvas.toDataURL();
  stillImages.set(key, url);
  return url;
}

/** The share of light a scene's plain stars keep for how crowded its plot is. */
function starCrowd({ bounds, stars }: Pick<SkyPlotScene, "bounds" | "stars">): number {
  const plain = stars.filter((star) => star.role === "star").length;
  const area = (bounds.right - bounds.left) * (bounds.bottom - bounds.top);
  return Math.max(CROWD.floor, Math.min(1, Math.sqrt(area / (Math.max(plain, 1) * CROWD.spacing))));
}

// The hero's three.js colours treat a hex tint as sRGB and light in linear values, so the chart converts the same way to match its stars, then eases them to the chart's saturation.
// Before that easing, `#ff8000` → [1.000, 0.216, 0.000].
function starTint(color: string): [number, number, number] {
  const value = Number.parseInt(skyTint(color).slice(1), 16);
  const linear = (channel: number) => {
    const unit = channel / 255;
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  };
  const [red, green, blue] = [linear(value >> 16), linear((value >> 8) & 255), linear(value & 255)];
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  const ease = (channel: number) => luminance + (channel - luminance) * SATURATION;
  return [ease(red), ease(green), ease(blue)];
}
