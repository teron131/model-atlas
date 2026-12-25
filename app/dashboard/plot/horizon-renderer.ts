/**
 * Paints the planet each dashboard section stands on: its data draws the lit edge, the sky rises on one side of that edge, and the planet's dark body carries the text on the other.
 * The distance to the edge is measured once per shape into a float texture, because walking every stretch of the edge for every pixel of a full window costs more than the light itself. Each frame then only lights that measurement.
 * A change of view blends the measurement of the last edge into the new one's, which bends one edge into the other without measuring any between them.
 * The sky's faint stars come from `starCatalogue`, which scatters and grades them as a photographed sky does; the measurement decides which of them show.
 */

import { clamp01, smoothstep } from "../../../src/model-atlas/math-utils";
import {
  easeShare,
  FOCUS_EASE,
  GRAIN_GLSL,
  hashUnit,
  HORIZON_LIGHT_GLSL,
  PAGE_LIGHT_GLSL,
  TWINKLE_GLSL,
} from "../shared/sky-light";
import type { PlotBounds, RimPoint, ScreenPoint } from "./geometry";
import {
  changesView,
  createTravel,
  fitCanvas,
  linkProgram,
  packedLength,
  type SkyProgram,
} from "./sky-layer";

/** All lengths and positions are CSS pixels in the owning plot's coordinates. */
export type HorizonScene = {
  /** The canvas's rectangle, which usually reaches past the plot to the window's edges. */
  area: PlotBounds;
  rim: readonly RimPoint[];
  /** The rest of the planet's outline, outside `area`, from the edge's end back to its start. */
  close: readonly ScreenPoint[];
  /**
   * The span over which the light runs from rose down to cobalt along an edge that stands upright; `null` for one that lies across the window.
   * An upright edge draws only its sky and leaves the planet to the page's ground, which the text beside it already stands on.
   */
  upright: { top: number; bottom: number } | null;
  /** The star the light gathers around. */
  leader: ScreenPoint | null;
  /** Dims the edge while another selection owns the chart's emphasis. */
  muted: boolean;
  /** Keeps the sky inside a small plot on a panel, instead of fading it into the sections around it. */
  contained: boolean;
  /** Where the chart's own dots stand free in the open sky, which its faint stars leave clear so none is read as one of them. */
  clearing: PlotBounds | null;
  /** Names what the edge measures. When it changes, the edge bends into its new shape; any other change is immediate, as is every one for `null`. */
  view: string | null;
  /** Scatters this sky's faint stars, from 0 to 1, so no two sections repeat a pattern. */
  seed: number;
  /** Draws one pixel per CSS pixel while the edge changes shape on every frame, since each change measures the whole canvas again. */
  moving: boolean;
};

// The edge's sky is measured in CSS pixels for a full dashboard plot this tall, and shrinks with a smaller plot so the light never outweighs it. Only the SVG drawing and an edge inside a panel or card shrink; one that spans the window keeps its full sky on any plot.
export const REFERENCE_PLOT_HEIGHT = 480;
// Room for the leaderboard's longest edge and its closing outline; a longer line loses its far end.
const MAX_LINE = 160;
const MUTED_LIGHT = 0.4;
// A new leader draws the light along the edge with this time constant, in seconds.
const LEADER_EASE = 0.35;
// The corners of a clearing that lies nowhere: every pixel is far beyond them.
const FAR_OUT = 1e5;
// A section's sky covers the whole window, so on large or dense screens it gives up pixels, which its soft light does not show, before it gives up frames.
const MAX_PIXELS = 5_000_000;

const HEADER = `
precision highp float;
#define MAX_LINE ${MAX_LINE}
uniform vec2 resolution;
uniform float pixelRatio;
`;

const QUAD = /* glsl */ `
attribute vec2 corner;
void main() {
  gl_Position = vec4(corner, 0.0, 1.0);
}
`;

// Red holds the signed distance to the edge, positive in the sky; green the edge's light there, blended over its stretches by nearness; blue the smooth distance the light's strands follow. Neither has a crease where two stretches of edge are equally near.
const MEASURE = /* glsl */ `
uniform vec3 line[MAX_LINE];
uniform int rimCount;
uniform int lineCount;
void main() {
  vec2 p = vec2(gl_FragCoord.x, resolution.y - gl_FragCoord.y) / pixelRatio;
  float toRim = 1e4;
  float level = 0.0;
  float levels = 0.0;
  float field = 0.0;
  bool inside = false;
  for (int i = 0; i < MAX_LINE - 1; i++) {
    if (i >= lineCount - 1) break;
    vec3 a = line[i];
    vec3 b = line[i + 1];
    if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    if (i < rimCount - 1) {
      vec2 ab = b.xy - a.xy;
      float len = max(length(ab), 1e-3);
      float along = dot(p - a.xy, ab) / len;
      float t = clamp(along / len, 0.0, 1.0);
      float d = length(p - a.xy - ab * t);
      float h = sqrt(max(dot(p - a.xy, p - a.xy) - along * along, 0.0) + 0.25);
      float pull = (atan((len - along) / h) + atan(along / h)) / (3.1416 * h);
      field += pull;
      level += mix(a.z, b.z, t) * pull * pull;
      levels += pull * pull;
      toRim = min(toRim, d);
    }
  }
  float soft = min(1.0 / max(field, 1e-4) - 0.5, 600.0);
  gl_FragColor = vec4(inside ? -toRim : toRim, level / max(levels, 1e-9), soft, 1.0);
}
`;

// What the edge's light and the stars above it both read from the measurement.
const SCENE_GLSL = /* glsl */ `
uniform sampler2D measured;
uniform sampler2D former;
uniform float travel;
uniform float dawn;
uniform float time;
uniform float strength;
uniform float reach;
uniform float blend;
uniform vec3 upright;
${GRAIN_GLSL}
// The measurement at a point of the canvas, each side of which runs from 0 to 1, on its way from the last view's edge to this one's. Between them the smooth distance matches neither, so the plain one stands in.
vec3 measureAt(vec2 at) {
  vec3 here = texture2D(measured, at).xyz;
  if (travel >= 1.0) return here;
  vec3 between = mix(texture2D(former, at).xyz, here, travel);
  between.z = mix(between.z, abs(between.x), smoothstep(0.0, 0.15, travel) * (1.0 - smoothstep(0.85, 1.0, travel)));
  return between;
}

// Fades in over the canvas's top, where the section above still shows, and out over its foot unless a planet lies there; a contained plot keeps its own hard edges.
float inset(float y, float height, float over) {
  float foot = 1.0 - smoothstep(height - 150.0, height, y) * upright.x;
  return mix(1.0, smoothstep(0.0, over, y) * foot, blend);
}
`;

// The edge as a flight has it now, measured, for the next flight to leave from.
const PAUSE = /* glsl */ `
${SCENE_GLSL}
void main() {
  gl_FragColor = vec4(measureAt(gl_FragCoord.xy / resolution), 1.0);
}
`;

const LIGHT = /* glsl */ `
uniform float veil;
uniform vec3 sun;
${SCENE_GLSL}
${HORIZON_LIGHT_GLSL}
void main() {
  vec2 size = resolution / pixelRatio;
  vec2 p = vec2(gl_FragCoord.x, resolution.y - gl_FragCoord.y) / pixelRatio;
  // At dawn the edge kindles first, then its light climbs the sky.
  float kindled = mix(0.25, 1.0, smoothstep(0.0, 0.3, dawn));
  float risen = mix(0.14, 1.0, smoothstep(0.08, 0.8, dawn));
  vec3 measure = measureAt(gl_FragCoord.xy / resolution);
  float toRim = abs(measure.x);
  float side = measure.x < 0.0 ? -1.0 : 1.0;
  float level = measure.y;
  float soft = measure.z / reach;
  // Where the edge has no light it has no line either: the planet dissolves into the dusk.
  float dusk = pow(1.0 - level, 3.0) * 240.0 * reach;
  float body = smoothstep(0.0, 1.0, clamp(0.5 - side * toRim / (1.0 / pixelRatio + dusk), 0.0, 1.0));
  float ground = 1.0 - upright.x;
  float open = inset(p.y, size.y, 120.0);
  float sky = veil * inset(p.y, size.y, 220.0);
  float across = mix(p.x / size.x, 1.0 - (p.y - upright.y) / max(upright.z - upright.y, 1.0), upright.x);
  vec3 light = horizonLight(clamp(across, 0.0, 1.0));
  light = mix(vec3(dot(light, vec3(0.2126, 0.7152, 0.0722))), light, 0.9);
  float lit = level * strength;
  float far = toRim / reach;
  vec3 colour = light * exp(-far / (122.0 * mix(0.45, 1.0, risen))) * 0.5 * lit * risen * (veil / 0.84) + mix(SKY_DEEP * 1.4, SKY_NEAR * 0.88, exp(-far / 240.0)) * sky;
  colour = colour * (1.0 - body) * open + PLANET_BODY * body * ground;

  // Light gathers in some stretches of the edge and thins in others, and gathers most around the leader.
  float axis = mix(p.x, p.y, upright.x);
  float away = axis - mix(sun.x, sun.y, upright.x);
  float gather = smoothstep(0.12, 0.88, mix(
    valueNoise(vec2(axis / 230.0, 5.0 + time * 0.012)),
    valueNoise(vec2(axis / 80.0, 9.0 - time * 0.016)),
    0.35
  ));
  float lead = exp(-away * away / 42000.0) * sun.z;
  float power = 0.36 + 0.6 * gather + 0.4 * lead;
  vec3 deep = mix(light, light * light * 1.35, 0.5);
  vec3 warm = mix(deep, vec3(1.0, 0.74, 0.62), 0.55 * lead);
  // Hair-fine strands change every pixel or two away from the edge but only every few hundred along it.
  float bent = soft + 5.0 * valueNoise(vec2(axis / 170.0, 3.0));
  float strand = valueNoise(vec2(bent / 1.3, axis / 300.0 + time * 0.02));
  float thread = valueNoise(vec2(bent / 3.1 + 17.0, axis / 420.0 - time * 0.015));
  float air = 1.0 - body;
  // Most of the glow is even: the hair-fine strands and the broader threads only ripple it, since a brighter thread reads as a line of its own.
  float ripple = 0.29 + strand * strand * 0.36 + thread * thread * thread * 0.35;
  vec3 shed = warm * ripple
    * (1.1 * exp(-soft / mix(7.0, 20.0, power)) + 0.14 * exp(-soft / 48.0)) * power * air * risen;
  float core = 1.0 - smoothstep(0.2, 1.05, toRim);
  shed += mix(warm, vec3(1.0), 0.74) * core * (0.5 + 0.62 * power) * kindled;
  shed += warm * exp(-toRim / 2.6) * 0.32 * power * air * kindled;
  // Bright light rolls off towards white instead of staying a pure colour.
  colour += (1.0 - exp(-1.35 * shed)) * lit * open;
  gl_FragColor = vec4(colour + dither(gl_FragCoord.xy), mix(sky, ground, body));
}
`;

// A Moffat profile, which is how a point of light lands on a camera behind air: a tight core with wide, faint wings.
const STAR_PROFILE = /* glsl */ `
#define SPREAD 0.85
#define FALLOFF 2.5
#define FAINTEST 0.004
`;

const STAR_VERTEX = /* glsl */ `
attribute vec3 place;
attribute vec3 nature;
uniform float seed;
uniform vec4 clearing;
varying vec3 vTint;
varying float vFlux;
varying vec2 vCentre;
${SCENE_GLSL}
${TWINKLE_GLSL}

// Pale, as starlight is: blue-white at 12,000 K, near white at 7,000 K, and warm at 4,000 K.
vec3 starColour(float cool) {
  vec3 hot = mix(vec3(0.5, 0.66, 1.0), vec3(0.92, 0.94, 1.0), smoothstep(0.0, 0.62, cool));
  return mix(hot, vec3(1.0, 0.74, 0.62), smoothstep(0.74, 1.0, cool));
}

void main() {
  vec2 size = resolution / pixelRatio;
  vec2 p = place.xy;
  vec2 across = vec2(p.x, size.y - p.y) / size;
  vec3 measure = measureAt(across);
  float toRim = abs(measure.x);
  float body = step(measure.x, 0.0);
  // Star clouds and the gaps between them, a few hundred pixels wide and ragged at the edges.
  float cloud = 0.68 * valueNoise(p / 230.0 + seed * 91.0) + 0.32 * valueNoise(p / 74.0 + seed * 57.0);
  vec2 beyond = max(clearing.xy - p, p - clearing.zw);
  float kept = smoothstep(0.0, 26.0, max(beyond.x, beyond.y));
  // Stars crowd along the lit edge as they do along the hero's, and barely cross it, since a speck over the planet would read as a model.
  float crowd = 0.36 * cloud * cloud * kept * (1.0 - body) + exp(-toRim / reach / mix(32.0, 3.5, body)) * measure.y * strength;
  float shown = smoothstep(0.0, 0.4, 1.0 - place.z / max(crowd, 1e-4));
  // In a clearing only stars too faint to be taken for a dot stay, along the edge.
  float flux = min(nature.x, mix(0.16, 1.0, kept)) * shown;
  // The glow along the edge would drown them, so they shine out of it as the hero's do.
  flux *= 1.0 + 0.7 * exp(-toRim / reach / 40.0) * measure.y;
  // At dawn they come out one by one.
  float lit = nature.z * 0.7;
  flux *= mix(0.3, 1.0, smoothstep(lit, lit + 0.3, dawn));
  flux *= twinkle(nature.z) * inset(p.y, size.y, 120.0) * mix(1.0, strength, 0.5);
  vFlux = flux;
  vTint = starColour(nature.y);
  vCentre = across * resolution;
  gl_Position = flux < FAINTEST ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(across * 2.0 - 1.0, 0.0, 1.0);
  // Every star is the same point of light, so a brighter one only shows more of its spread.
  gl_PointSize = 2.0 * SPREAD * pixelRatio * sqrt(pow(max(flux, FAINTEST) / FAINTEST, 1.0 / FALLOFF) - 1.0) + 2.0;
}
`;

const STAR_FRAGMENT = /* glsl */ `
varying vec3 vTint;
varying float vFlux;
varying vec2 vCentre;
${PAGE_LIGHT_GLSL}
void main() {
  vec2 off = (gl_FragCoord.xy - vCentre) / (SPREAD * pixelRatio);
  float landed = vFlux * pow(1.0 + dot(off, off), -FALLOFF);
  // An overexposed core bleaches to white, as on film.
  gl_FragColor = pageLight(1.0 - exp(-1.3 * vTint * max(landed - FAINTEST, 0.0)));
}
`;

const STAR_TILE = 256;
const STARS_PER_TILE = 2200;
const STAR_ATTRIBUTES = [
  ["place", 3],
  ["nature", 3],
] as const;
const STAR_STRIDE = packedLength(STAR_ATTRIBUTES);
// Star counts rise about this fast towards fainter light in a photographed sky: ten times fainter, some sixteen times as many.
const COUNT_SLOPE = 1.2;
const FAINT_FLUX = 0.12;
const BRIGHT_FLUX = 2.4;

/**
 * The faint stars over `columns` by `rows` tiles, six numbers each: x and y in CSS pixels, the crowding from 0 to 1 at which it appears, its light, its temperature from 0 (hot) to 1 (cool), and its twinkle's seed.
 * Each star falls anywhere, independently of the others, so they clump and leave gaps; a grid, even a jittered one, spaces them too evenly. A tile's stars depend only on the seed and its place, so a wider window adds stars without moving any.
 */
function starCatalogue(seed: number, columns: number, rows: number): Float32Array {
  const stars = new Float32Array(columns * rows * STARS_PER_TILE * STAR_STRIDE);
  let at = 0;
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const random = randomSequence(hashUnit(`${seed}:${column}:${row}`) * 2 ** 32);
      for (let index = 0; index < STARS_PER_TILE; index++) {
        stars[at++] = (column + random()) * STAR_TILE;
        stars[at++] = (row + random()) * STAR_TILE;
        stars[at++] = random();
        stars[at++] = Math.min(FAINT_FLUX * (1 - random()) ** (-1 / COUNT_SLOPE), BRIGHT_FLUX);
        stars[at++] = random();
        stars[at++] = random();
      }
    }
  return stars;
}

/** Repeatable numbers in [0, 1) from one seed (mulberry32). */
function randomSequence(start: number): () => number {
  let state = start >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/**
 * Compile the horizon for `canvas`, or return null where the browser lacks WebGL 2 or float render targets, which leaves a chart its SVG horizon.
 * `setScene` sizes the canvas and measures the edge; `draw` lights one frame, `dawn` of the way to full light, and moves the leader's light, the edge's dimming, and any change of view on by `elapsed` seconds, where Infinity settles them at once.
 */
export function createHorizonRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
  });
  if (gl == null || gl.getExtension("EXT_color_buffer_float") == null) return null;
  const measure = linkProgram(gl, { header: HEADER, vertex: QUAD, fragment: MEASURE });
  const light = linkProgram(gl, { header: HEADER, vertex: QUAD, fragment: LIGHT });
  const star = linkProgram(gl, {
    header: HEADER + STAR_PROFILE,
    vertex: STAR_VERTEX,
    fragment: STAR_FRAGMENT,
  });
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const createMeasurement = () => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as const)
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    return { texture, size: "" };
  };
  // The edge on show and, while a change of view runs, the one it came from.
  let measured = createMeasurement();
  let former = createMeasurement();
  let spare = createMeasurement();
  const travel = createTravel();
  // Compiled by the first change of view that interrupts another.
  let pause: SkyProgram | null = null;
  const target = gl.createFramebuffer();
  const catalogue = gl.createBuffer();
  let catalogued = { seed: -1, columns: 0, rows: 0 };
  let scene: HorizonScene | null = null;
  let ratio = 1;
  // Where along the rim, as a share of its length, the leader's light stands.
  let held: number | null = null;
  let leaderAt = 0;
  // The edge's light, which a chart's focus dims.
  let strength: number | null = null;

  const frame = (program: SkyProgram) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(program.uniform("resolution"), canvas.width, canvas.height);
    gl.uniform1f(program.uniform("pixelRatio"), ratio);
  };
  const fill = (program: SkyProgram) => {
    frame(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    program.readBuffer([["corner", 2]]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  /** Point the framebuffer at a measurement, which takes the canvas's size. */
  const measureInto = (measurement: typeof measured) => {
    const { width, height } = canvas;
    const size = `${width}x${height}`;
    gl.bindTexture(gl.TEXTURE_2D, measurement.texture);
    if (measurement.size !== size) {
      measurement.size = size;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      measurement.texture,
      0,
    );
  };
  const readFlight = (program: SkyProgram) => {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, travel.share() < 1 ? former.texture : measured.texture);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, measured.texture);
    gl.uniform1i(program.uniform("measured"), 0);
    gl.uniform1i(program.uniform("former"), 1);
    gl.uniform1f(program.uniform("travel"), travel.share());
  };
  /** Make the edge as drawn the one the coming flight leaves, wherever the last flight has brought it. */
  const depart = () => {
    if (travel.share() < 1) {
      pause ??= linkProgram(gl, { header: HEADER, vertex: QUAD, fragment: PAUSE });
      measureInto(spare);
      gl.useProgram(pause.program);
      readFlight(pause);
      fill(pause);
      [former, spare] = [spare, former];
    } else [measured, former] = [former, measured];
    travel.start();
  };

  return {
    context: gl,
    setScene(next: HorizonScene, pixelRatio: number) {
      const travels = changesView(scene, next);
      scene = next;
      const { area, rim, close } = next;
      const size = { width: area.right - area.left, height: area.bottom - area.top };
      ratio = Math.min(
        next.moving ? 1 : pixelRatio,
        Math.sqrt(MAX_PIXELS / (size.width * size.height)),
      );
      fitCanvas(canvas, size, ratio);
      if (travels && measured.size === `${canvas.width}x${canvas.height}`) depart();
      const start = rim[0]!;
      const line = [
        ...rim,
        ...close.map((point) => ({ ...point, level: 0 })),
        { ...start, level: 0 },
      ].slice(0, MAX_LINE);
      const points = new Float32Array(MAX_LINE * 3);
      line.forEach(({ x, y, level }, index) =>
        points.set([x - area.left, y - area.top, level], index * 3),
      );
      measureInto(measured);
      gl.useProgram(measure.program);
      gl.uniform3fv(measure.uniform("line"), points);
      gl.uniform1i(measure.uniform("rimCount"), rim.length);
      gl.uniform1i(measure.uniform("lineCount"), line.length);
      fill(measure);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const columns = Math.ceil(size.width / STAR_TILE);
      const rows = Math.ceil(size.height / STAR_TILE);
      if (
        catalogued.seed !== next.seed ||
        catalogued.columns !== columns ||
        catalogued.rows !== rows
      ) {
        catalogued = { seed: next.seed, columns, rows };
        gl.bindBuffer(gl.ARRAY_BUFFER, catalogue);
        gl.bufferData(gl.ARRAY_BUFFER, starCatalogue(next.seed, columns, rows), gl.STATIC_DRAW);
      }
      if (next.leader != null) leaderAt = nearestShare(rim, next.leader);
    },
    draw(time: number, elapsed: number, dawn: number): boolean {
      if (scene == null) return false;
      const { area, rim, upright, contained, muted, leader, clearing } = scene;
      const travelling = travel.advance(elapsed);
      held ??= leaderAt;
      held += (leaderAt - held) * easeShare(elapsed, LEADER_EASE);
      const lit = muted ? MUTED_LIGHT : 1;
      strength ??= lit;
      strength += (lit - strength) * easeShare(elapsed, FOCUS_EASE);
      if (Math.abs(lit - strength) < 0.005) strength = lit;
      const sun = pointAt(rim, held);
      for (const program of [light, star]) {
        gl.useProgram(program.program);
        readFlight(program);
        gl.uniform1f(program.uniform("dawn"), dawn);
        gl.uniform1f(program.uniform("time"), time);
        gl.uniform1f(program.uniform("strength"), strength);
        gl.uniform1f(
          program.uniform("reach"),
          contained ? Math.min(1, (area.bottom - area.top) / REFERENCE_PLOT_HEIGHT) : 1,
        );
        gl.uniform1f(program.uniform("blend"), contained ? 0 : 1);
        gl.uniform3f(
          program.uniform("upright"),
          upright == null ? 0 : 1,
          (upright?.top ?? 0) - area.top,
          (upright?.bottom ?? 1) - area.top,
        );
      }

      gl.useProgram(light.program);
      gl.uniform1f(light.uniform("veil"), contained ? 0.42 : 0.84);
      gl.uniform3f(
        light.uniform("sun"),
        sun.x - area.left,
        sun.y - area.top,
        leader == null ? 0 : smoothstep(dawn),
      );
      fill(light);

      gl.useProgram(star.program);
      gl.uniform1f(star.uniform("seed"), scene.seed);
      gl.uniform4f(
        star.uniform("clearing"),
        (clearing?.left ?? FAR_OUT) - area.left,
        (clearing?.top ?? FAR_OUT) - area.top,
        (clearing?.right ?? -FAR_OUT) - area.left,
        (clearing?.bottom ?? -FAR_OUT) - area.top,
      );
      frame(star);
      gl.bindBuffer(gl.ARRAY_BUFFER, catalogue);
      star.readBuffer(STAR_ATTRIBUTES);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, catalogued.columns * catalogued.rows * STARS_PER_TILE);
      gl.disable(gl.BLEND);
      return travelling || strength !== lit || Math.abs(leaderAt - held) > 0.0005;
    },
    dispose() {
      gl.deleteBuffer(quad);
      gl.deleteBuffer(catalogue);
      for (const { texture } of [measured, former, spare]) gl.deleteTexture(texture);
      gl.deleteFramebuffer(target);
      for (const linked of [measure, light, star, pause]) gl.deleteProgram(linked?.program ?? null);
    },
  };
}

function stretches(rim: readonly ScreenPoint[]) {
  let total = 0;
  const parts = rim.slice(1).map((to, index) => {
    const from = rim[index]!;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const part = { from, to, length, start: total };
    total += length;
    return part;
  });
  return { parts, total: Math.max(total, 1) };
}

/** The share of the rim's length at which it passes nearest `point`. */
function nearestShare(rim: readonly ScreenPoint[], point: ScreenPoint): number {
  const { parts, total } = stretches(rim);
  let nearest = { distance: Infinity, share: 0 };
  for (const { from, to, length, start } of parts) {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const t =
      length === 0 ? 0 : clamp01(((point.x - from.x) * dx + (point.y - from.y) * dy) / length ** 2);
    const distance = Math.hypot(from.x + dx * t - point.x, from.y + dy * t - point.y);
    if (distance < nearest.distance) nearest = { distance, share: (start + t * length) / total };
  }
  return nearest.share;
}

function pointAt(rim: readonly ScreenPoint[], share: number): ScreenPoint {
  const { parts, total } = stretches(rim);
  const at = share * total;
  const part = parts.find(({ start, length }) => at <= start + length) ?? parts.at(-1);
  if (part == null) return rim[0]!;
  const t = part.length === 0 ? 0 : (at - part.start) / part.length;
  return {
    x: part.from.x + (part.to.x - part.from.x) * t,
    y: part.from.y + (part.to.y - part.from.y) * t,
  };
}
