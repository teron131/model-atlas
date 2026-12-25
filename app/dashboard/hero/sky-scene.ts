/** The frontier sky: models rise as stars over a glowing horizon, and scrolling scopes the camera past the horizon while the stars go out, leaving plain night behind the dashboard. */

import * as THREE from "three";

import { clamp01, smoothstep } from "../../../src/model-atlas/math-utils";
import {
  easeShare,
  FOCUS_EASE,
  FRONTIER_SPRITE,
  GRAIN_GLSL,
  hashUnit,
  HORIZON_LIGHT_GLSL,
  skyPixelRatio,
  STAR_FRAGMENT,
  STAR_LIGHT_GLSL,
  STAR_SPRITE,
  TWINKLE_GLSL,
} from "../shared/sky-light";

// The research content behaves as the z = 0 plane; the hero camera sits this far in front of it.
export const CAMERA_DISTANCE = 12;
export const FIELD_OF_VIEW = 30;
const TAN_HALF_FOV = Math.tan((FIELD_OF_VIEW / 360) * Math.PI);
// Horizon height until the hero measures where its title ends, as a share of the viewport measured from the bottom.
const HORIZON = 0.3;
// Scoping in leaves the planet: its horizon falls to this height, below the viewport.
const SCOPED_HORIZON = -0.34;
// The planet is a circle sized in viewport widths, so its arc keeps one shape at every aspect ratio; scoping in tightens it toward the limb.
const PLANET_RADIUS = 1.5;
const LIMB_RADIUS = 0.9;
// Release order runs across this share of the viewport's width, starting this far in from its left edge.
const RELEASE_LEFT = 0.045;
const RELEASE_SPAN = 0.87;
// The lean peaks at 4/27 of GRAVITY pixels, a third of the way to the edge of the pointer's reach.
const GRAVITY_REACH = 170;
const GRAVITY = 72;
// Time constant in seconds for the motes following the pointer.
const POINTER_EASE = 0.09;
const DUST = 1_400;
// Moving dust smears over this much of a second, and no further than this many CSS pixels.
const SHUTTER = 1 / 100;
const MAX_STREAK = 6;
// Depth band of model stars; the camera never travels past the nearest of them.
const NEAREST_STAR = -2;
const STAR_DEPTH = 10;
const NEAR_DISTANCE = CAMERA_DISTANCE - NEAREST_STAR;
// Drift in CSS pixels at the nearest stars, converted once to world space for the entire field.
const WANDER = 3;
// The opening scatters ignition: starting this far into it, each star lights at its own moment within this share of it, so the sky fills in everywhere at once rather than along any direction.
const IGNITION_START = 0.2;
const IGNITION_SPREAD = 0.58;
// A star is up this far into the opening past its ignition; its name and its hit area wait for that.
const IGNITION_RISE = 0.04;

export type HeroStar = {
  key: string;
  /** Release-date position from 0 (oldest) to 1 (newest). */
  across: number;
  /** Height blends score and percentile to spread the crowded middle of the sky. */
  altitude: number;
  /** Size and brightness track the unwarped Intelligence score. */
  strength: number;
  colour: string;
  /** Frontier-role models carry a name and diffraction spikes. */
  label: string | null;
  /** Identification shown when the star is explored. */
  name: string;
  provider: string;
  intelligence: number;
  releaseEpochSeconds: number;
};

/** Where a named frontier star currently appears, in CSS pixels, with its label's fade. */
export type HeroLabel = { index: number; label: string; x: number; y: number; opacity: number };

export type HeroFrame = {
  /** Seconds on the shared sky clock, or 0 while the page is hidden or asks for less motion, when nothing twinkles or drifts. */
  time: number;
  /** Seconds since the previous rendered frame, which transitions ease over; Infinity for a first frame or under reduced motion, so they snap. */
  elapsed: number;
  /** Opening progress from 0 to 1. */
  intro: number;
  /** Hero progress from 0 (at rest) to 1 (scrolled away); always 0 under reduced motion. */
  progress: number;
  /** The pointer in CSS pixels while it rests over open sky; null over a surface that covers the sky, off the page, or under reduced motion. */
  pointer: { x: number; y: number } | null;
};

/** A star's place on the chart, the slow path it wanders around that place, and the pointer's pull on it, with where they have carried it this frame. */
type PlacedStar = {
  rest: THREE.Vector3;
  world: THREE.Vector3;
  ignition: number;
  proximity: number;
  rateX: number;
  rateY: number;
  phaseX: number;
  phaseY: number;
  /** Time constant, in seconds, of the star answering the pointer, its own so a neighbourhood never moves in lockstep. */
  ease: number;
  /** The pointer's current pull, in CSS pixels on screen. */
  pullX: number;
  pullY: number;
};

// Every sky shader reads these constants as #defines, each written as a GLSL float.
const SKY_DEFINES = Object.fromEntries(
  Object.entries({
    CAMERA_DISTANCE,
    TAN_HALF_FOV,
    PLANET_RADIUS,
    STAR_SPRITE,
    FRONTIER_SPRITE,
    GRAVITY_REACH,
    GRAVITY,
    NEAR_DISTANCE,
    MAX_STREAK,
    IGNITION_RISE,
  }).map(([name, value]) => [name, Number.isInteger(value) ? value.toFixed(1) : String(value)]),
);

const SHARED_GLSL = /* glsl */ `
uniform float time;
uniform float intro;
uniform float pixelRatio;
`;

// The planet's rim as a signed distance, shared by the horizon and by the dust it hides.
const PLANET_GLSL = /* glsl */ `
uniform vec2 resolution;
uniform float aspect;
uniform float horizon;
uniform float scope;
uniform float shrink;

// Distance from the rim in viewport heights, positive above it, while the radius is set in widths.
float rimDistance(vec2 uv) {
  float radius = PLANET_RADIUS * shrink * aspect;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y);
  return length(p - vec2(0.0, horizon - radius)) - radius;
}
`;

const HORIZON_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Light runs along the rim in `crossing` seconds, then leaves it dark for `gap` seconds, which is what sets how often the light reads; the first pass starts `start` seconds into the sky clock as the stars begin to light, and outlasts the 3.6-second opening by about a second.
const RIM_PULSE = { start: 0.7, crossing: 4, gap: 12 };

// The pulse runs just past both ends of the rim (0 to 1) so the glow enters and leaves smoothly. At time zero, including reduced motion, it rests beyond the far end.
const RIM_PULSE_GLSL = /* glsl */ `
float rimPulse(out float visibility) {
  float progress = mod(time - ${RIM_PULSE.start.toFixed(1)}, ${(RIM_PULSE.crossing + RIM_PULSE.gap).toFixed(1)}) / ${RIM_PULSE.crossing.toFixed(1)};
  float position = progress * 1.1 - 0.05;
  visibility = smoothstep(-0.05, 0.02, min(position, 1.0 - position));
  return position;
}
`;

// The fine points along the sunlit limb are procedural. Only the stars in the sky above the title represent models.
const HORIZON_FRAGMENT = /* glsl */ `
${SHARED_GLSL}
${PLANET_GLSL}
${GRAIN_GLSL}
${HORIZON_LIGHT_GLSL}
${RIM_PULSE_GLSL}
uniform float dawn;
varying vec2 vUv;

float clouds(vec2 p) {
  float total = 0.0;
  float amplitude = 0.5;
  for (int octave = 0; octave < 4; octave++) {
    total += amplitude * valueNoise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    amplitude *= 0.5;
  }
  return total;
}

// A mote keeps its own place in the palette as the sun passes.
vec3 glints(vec2 p, float warm) {
  vec2 cell = floor(p);
  float seed = grainHash(cell);
  vec2 offset = fract(p) - 0.12 - 0.76 * vec2(grainHash(cell + 12.0), grainHash(cell + 31.0));
  float r2 = dot(offset, offset);
  float core = exp(-r2 * 310.0) + 0.14 * exp(-r2 * 45.0);
  vec3 tint = mix(horizonLight(grainHash(cell + 7.0)), AMBER, warm);
  float brightness = core * seed * seed * (0.84 + 0.16 * sin(1.8 * time + seed * 93.0));
  return mix(tint, vec3(1.0), 0.2) * brightness;
}

void main() {
  float toRim = rimDistance(vUv);
  float across = vUv.x - 0.5;
  vec2 p = vec2(across * aspect, vUv.y);
  float light = (0.9 + 0.1 * sin(time * 0.4)) * dawn;
  float scale = min(1.0, aspect) * shrink;
  float y = toRim / scale;
  float d = abs(y);
  // Keep the chart's cobalt-to-rose gradient close to the rim so the upper sky stays indigo.
  vec3 rim = mix(horizonLight(0.4), horizonLight(vUv.x), exp(-d * 10.0));
  float depth = smoothstep(horizon - 0.05, 1.0, vUv.y);
  // The opening keeps its sky calm behind the title by mixing charcoal into it before the rim's light is added.
  vec3 sky = mix(SKY_NEAR, SKY_DEEP, depth);
  sky = mix(vec3(0.043, 0.063, 0.086), sky, mix(0.56, 1.0, scope));
  sky += rim * exp(-abs(toRim) * 4.5 / shrink) * 0.44 * light;
  // Faint nebulae fill the deep sky once the camera scopes past the horizon, fading toward its deepest part: at full strength there their light would be several times the sky's own, and the gaps between clouds would read as dark stains.
  float cloud = clouds(p * 1.1 + vec2(time * 0.008, scope * 0.6));
  sky += mix(vec3(0.24, 0.14, 0.56), vec3(0.08, 0.2, 0.62), cloud) * smoothstep(0.3, 0.95, cloud) * (0.07 + scope * 0.2) * mix(0.9, 0.25, depth);
  vec3 planet = PLANET_BODY + rim * exp(-d * 24.0) * 0.18 * light;
  vec3 colour = mix(planet, sky, smoothstep(-0.003, 0.003, y));

  if (d < 0.4) {
    float grain = grainHash(gl_FragCoord.xy) - 0.5;
    // The spark, its halo and the dust it lights all follow the same pulse.
    float visible;
    float pulse = rimPulse(visible);
    float x = (vUv.x - pulse) * aspect / scale;
    float warm = visible * exp(-abs(x) * 7.0);
    float halo = warm * exp(-d * 25.0) * light;
    vec3 band = mix(rim, AMBER, warm);
    // Let the amber displace some of the sky's blue before the two lights add up to pink.
    colour.b *= 1.0 - 0.72 * halo;
    colour += light * (band * exp(-d * 55.0) * 0.78 + vec3(0.82, 0.86, 1.0) * exp(-d * 340.0));
    colour += AMBER * halo * 0.58;
    float radius = length(vec2(x, y * 1.08));
    float flare = exp(-radius * 26.0) * 0.36 + 0.26 * exp(-abs(x) * 8.0 - d * 190.0);
    colour += vec3(1.0, 0.74, 0.44) * (flare + exp(-radius * 76.0)) * visible * light;

    // The scattered light falls off more slowly on the night side, away from the selectable model stars.
    float falloff = exp(-d * (y > 0.0 ? 38.0 : 20.0));
    vec2 dust = vec2(p.x / scale, y);
    vec3 points = glints(dust * 174.0, warm) + 1.85 * glints(dust * 62.0, warm);
    colour += points * falloff * 2.8 * light;
    colour *= 1.0 + grain * (0.11 + 0.17 * exp(-d * 28.0)) * light * (1.0 - smoothstep(0.2, 0.4, d));
  }
  gl_FragColor = vec4(colour + dither(gl_FragCoord.xy), 1.0);
}
`;

const STAR_LIGHT_VERTEX = /* glsl */ `
${SHARED_GLSL}
${TWINKLE_GLSL}
${RIM_PULSE_GLSL}
uniform float scope;

// The moving spark lights every point above it, including the faint ones between models.
float sparkGlint(vec4 screen) {
  float visible;
  float spark = rimPulse(visible);
  float across = screen.x / screen.w * 0.5 + 0.5;
  return visible * (1.0 - scope) * (1.0 - smoothstep(0.0, 0.075, abs(across - spark)));
}

float starBrightness(float seed, float glint) {
  return twinkle(seed) + 0.42 * glint;
}
`;

const STAR_VERTEX = /* glsl */ `
${STAR_LIGHT_VERTEX}
attribute vec3 tint;
attribute float size;
attribute float seed;
attribute float frontier;
attribute float ignition;
attribute float focus;
uniform float starlight;
varying vec3 vTint;
varying float vSize;
varying float vSpan;
varying float vGlow;
varying float vFlash;
varying float vFrontier;
varying float vRays;
varying float vSeed;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * view;
  // Stars keep their hero size at the hero distance and grow as the camera scopes in.
  float approach = (CAMERA_DISTANCE - position.z) / -view.z;
  float lit = intro - ignition;
  float glint = sparkGlint(gl_Position);
  float span = size * mix(STAR_SPRITE, FRONTIER_SPRITE, frontier);
  span += frontier * 14.0 * glint;
  span = mix(span, 48.0 + frontier * 34.0, focus);
  gl_PointSize = span * pixelRatio * approach;
  vSpan = span / (size * STAR_SPRITE);
  vTint = tint;
  vSize = gl_PointSize;
  vGlow = smoothstep(0.0, IGNITION_RISE, lit) * (starBrightness(seed, glint) + 0.36 * focus) * starlight;
  vFlash = step(0.0, lit) * exp(-max(lit, 0.0) * 16.0);
  vFrontier = frontier + focus * (1.25 - 0.9 * frontier);
  vRays = smoothstep(0.01, 0.16, lit);
  vSeed = seed;
}
`;

// Project each mote at a fixed depth through both camera poses. Only camera travel leaves a streak.
const DUST_VERTEX = /* glsl */ `
${STAR_LIGHT_VERTEX}
attribute float seed;
uniform vec2 resolution;
uniform float aspect;
uniform float wander;
uniform float motelight;
uniform mat4 previousView;
uniform float shutter;
uniform vec2 pointer;
uniform float pull;
varying vec3 vTint;
varying float vGlow;
varying vec2 vStreak;
varying float vRadius;

void main() {
  vec2 viewport = resolution / pixelRatio;
  float depth = CAMERA_DISTANCE - position.z;
  float proximity = NEAR_DISTANCE / depth;
  vec2 drift = vec2(
    sin(time * (0.38 + seed * 0.3) + seed * 40.0),
    sin(time * (0.34 + fract(seed * 7.31) * 0.3) + seed * 23.0)
  );
  vec2 home = position.xy * vec2(aspect, 1.0) * depth * TAN_HALF_FOV;
  vec4 world = vec4(home + drift * wander, position.z, 1.0);
  vec4 view = viewMatrix * world;
  gl_Position = projectionMatrix * view;
  vec4 previous = projectionMatrix * previousView * world;
  vec2 motion = (gl_Position.xy / gl_Position.w - previous.xy / previous.w) * 0.5 * resolution * shutter;
  float limit = MAX_STREAK * pixelRatio;
  if (length(motion) > limit * 6.0) motion = vec2(0.0);
  motion *= min(1.0, limit / max(length(motion), 0.001));
  float scale = min(2.0, NEAR_DISTANCE / -view.z);
  float size = mix(7.0, 13.0, seed) * pixelRatio * scale;
  float streak = length(motion);
  gl_PointSize = size + streak;
  vStreak = vec2(motion.x, -motion.y) * 0.5 / gl_PointSize;
  vRadius = 0.5 * size / gl_PointSize;
  // Motes near the pointer lean toward it as the model stars do, the lean fading in and out with the pointer.
  vec2 toward = pointer - vec2(gl_Position.x / gl_Position.w * 0.5 + 0.5, 0.5 - gl_Position.y / gl_Position.w * 0.5) * viewport;
  float reach = length(toward) / GRAVITY_REACH;
  if (reach < 1.0 && pull > 0.0) {
    vec2 lean = toward * (GRAVITY / GRAVITY_REACH) * proximity * (1.0 - reach) * (1.0 - reach) * pull;
    gl_Position.xy += vec2(lean.x, -lean.y) * 2.0 / viewport * gl_Position.w;
  }
  vTint = mix(vec3(0.28, 0.44, 1.0), vec3(0.92, 0.53, 0.65), pow(fract(seed * 17.0), 3.0));
  float light = starBrightness(seed, sparkGlint(gl_Position));
  vGlow = (0.2 + 0.24 * seed) * light * smoothstep(0.0, 0.25, intro) * motelight * size / gl_PointSize;
}
`;

const DUST_FRAGMENT = /* glsl */ `
${PLANET_GLSL}
${STAR_LIGHT_GLSL}
varying vec3 vTint;
varying float vGlow;
varying vec2 vStreak;
varying float vRadius;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float along = clamp(dot(p, vStreak) / max(dot(vStreak, vStreak), 1e-6), -1.0, 1.0);
  float r = length(p - vStreak * along) / vRadius;
  // The planet is solid: motes set behind its rim and dim through its atmosphere.
  float clear = smoothstep(0.0, 0.03 * shrink, rimDistance(gl_FragCoord.xy / resolution));
  gl_FragColor = vec4(starLight(vTint, r) * vGlow * clear, 1.0);
}
`;

/** Stars are placed by their hero screen position at their own depth, so the opening composition is exact while scrolling still produces true parallax. */
export function createHeroSky(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const pixelRatio = skyPixelRatio();
  const uniforms = {
    time: { value: 0 },
    intro: { value: 0 },
    pixelRatio: { value: pixelRatio },
    resolution: { value: new THREE.Vector2(1, 1) },
    aspect: { value: 1 },
    horizon: { value: HORIZON },
    dawn: { value: 1 },
    scope: { value: 0 },
    shrink: { value: 1 },
    starlight: { value: 1 },
    motelight: { value: 1 },
  };
  const additive = {
    uniforms,
    defines: SKY_DEFINES,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  };

  const horizonMaterial = new THREE.ShaderMaterial({
    vertexShader: HORIZON_VERTEX,
    fragmentShader: HORIZON_FRAGMENT,
    uniforms,
    defines: SKY_DEFINES,
    depthTest: false,
    depthWrite: false,
  });
  const horizon = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), horizonMaterial);
  horizon.frustumCulled = false;
  horizon.renderOrder = -1;

  const dustGeometry = new THREE.BufferGeometry();
  const dustPositions = new Float32Array(DUST * 3);
  const dustSeeds = new Float32Array(DUST);
  let state = 0x5ca1e;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let mote = 0; mote < DUST; mote++) {
    // Overscan above the opening frame covers the extra sky revealed as the camera tilts up.
    dustPositions[mote * 3] = random() * 2.3 - 1.15;
    dustPositions[mote * 3 + 1] = random() * 2.5 - 1.05;
    dustPositions[mote * 3 + 2] = NEAREST_STAR - random() * STAR_DEPTH * 1.6;
    dustSeeds[mote] = random();
  }
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  dustGeometry.setAttribute("seed", new THREE.BufferAttribute(dustSeeds, 1));
  const dustUniforms = {
    ...uniforms,
    wander: { value: 0 },
    previousView: { value: new THREE.Matrix4() },
    shutter: { value: 0 },
    pointer: { value: new THREE.Vector2() },
    pull: { value: 0 },
  };
  const dustMaterial = new THREE.ShaderMaterial({
    vertexShader: DUST_VERTEX,
    fragmentShader: DUST_FRAGMENT,
    ...additive,
    uniforms: dustUniforms,
  });
  const dust = new THREE.Points(dustGeometry, dustMaterial);
  dust.frustumCulled = false;

  const starGeometry = new THREE.BufferGeometry();
  const starMaterial = new THREE.ShaderMaterial({
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    ...additive,
  });
  const starPoints = new THREE.Points(starGeometry, starMaterial);
  starPoints.frustumCulled = false;
  scene.add(horizon, dust, starPoints);

  let stars: HeroStar[] = [];
  let placed: PlacedStar[] = [];
  let starPositions = new THREE.BufferAttribute(new Float32Array(0), 3);
  let focus = new THREE.BufferAttribute(new Float32Array(0), 1);
  let named: { label: string; index: number }[] = [];
  let width = 1;
  let height = 1;
  let starBounds = { top: 0, bottom: 1 };
  let scope = 0;
  let horizonTop: number | null = null;
  let stirring = false;
  const pointerTarget = new THREE.Vector2();
  const colour = new THREE.Color();
  const projected = new THREE.Vector3();

  /** Hero horizon height as a share of the viewport from the bottom. */
  const restingHorizon = () => (horizonTop == null ? HORIZON : 1 - horizonTop / height);

  /** Scene units one CSS pixel spans at the star plane. */
  const unitsPerPixel = () => (2 * CAMERA_DISTANCE * TAN_HALF_FOV) / height;

  const layout = () => {
    const units = unitsPerPixel();
    const positions = new Float32Array(stars.length * 3);
    const tints = new Float32Array(stars.length * 3);
    const sizes = new Float32Array(stars.length);
    const seeds = new Float32Array(stars.length);
    const frontiers = new Float32Array(stars.length);
    const ignitions = new Float32Array(stars.length);
    named = [];
    placed = stars.map((star, index) => {
      const seed = hashUnit(star.key);
      const depth = NEAREST_STAR - seed * STAR_DEPTH;
      const perspective = (CAMERA_DISTANCE - depth) / CAMERA_DISTANCE;
      const screenX = width * (RELEASE_LEFT + star.across * RELEASE_SPAN);
      const screenY = starBounds.bottom - star.altitude * (starBounds.bottom - starBounds.top);
      const x = (screenX - width / 2) * units * perspective;
      const y = -(screenY - height / 2) * units * perspective;
      const ignition = IGNITION_START + hashUnit(`${star.key}:ignition`) * IGNITION_SPREAD;
      positions.set([x, y, depth], index * 3);
      colour.set(star.colour);
      tints.set([colour.r, colour.g, colour.b], index * 3);
      sizes[index] = (2.2 + star.strength ** 1.5 * 5.5) * (star.label == null ? 1 : 1.2);
      seeds[index] = seed;
      frontiers[index] = star.label == null ? 0 : 1;
      ignitions[index] = ignition;
      if (star.label != null) named.push({ label: star.label, index });
      const pathX = hashUnit(`${star.key}:x`);
      const pathY = hashUnit(`${star.key}:y`);
      return {
        rest: new THREE.Vector3(x, y, depth),
        world: new THREE.Vector3(x, y, depth),
        ignition,
        proximity: NEAR_DISTANCE / (CAMERA_DISTANCE - depth),
        rateX: (2 * Math.PI) / (9 + 6 * pathX),
        rateY: (2 * Math.PI) / (10 + 7 * pathY),
        phaseX: pathX * 40,
        phaseY: pathY * 40,
        ease: 0.09 + 0.09 * seed,
        pullX: 0,
        pullY: 0,
      };
    });
    starPositions = new THREE.BufferAttribute(positions, 3);
    focus = new THREE.BufferAttribute(new Float32Array(stars.length), 1);
    starGeometry.setAttribute("focus", focus);
    starGeometry.setAttribute("position", starPositions);
    starGeometry.setAttribute("tint", new THREE.BufferAttribute(tints, 3));
    starGeometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
    starGeometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 1));
    starGeometry.setAttribute("frontier", new THREE.BufferAttribute(frontiers, 1));
    starGeometry.setAttribute("ignition", new THREE.BufferAttribute(ignitions, 1));
  };

  /** Current CSS-pixel position of a world point, after the latest camera update. */
  const screenOf = (point: THREE.Vector3) => {
    projected.copy(point).project(camera);
    return { x: (projected.x * 0.5 + 0.5) * width, y: (0.5 - projected.y * 0.5) * height };
  };

  return {
    setStars(next: HeroStar[]) {
      stars = next;
      layout();
    },
    resize(nextWidth: number, nextHeight: number, bounds: { top: number; bottom: number }) {
      width = nextWidth;
      height = nextHeight;
      starBounds = bounds;
      uniforms.aspect.value = width / height;
      uniforms.resolution.value.set(
        Math.floor(width * pixelRatio),
        Math.floor(height * pixelRatio),
      );
      layout();
    },
    /** Where the hero horizon sits, in CSS pixels from the top of the viewport at rest; null keeps the default height. */
    setHorizon(top: number | null) {
      horizonTop = top;
    },
    stars: () => stars,
    /** The star nearest a pointer position, if any lies within reach in CSS pixels. */
    nearest(x: number, y: number, reach: number): number | null {
      camera.updateMatrixWorld();
      let best: number | null = null;
      let bestDistance = Infinity;
      placed.forEach(({ world, ignition }, index) => {
        if (uniforms.intro.value < ignition + IGNITION_RISE) return;
        const point = screenOf(world);
        // A few pixels of tolerance keep a drifting star from dropping in and out at the edge of its hit area.
        const distance = Math.hypot(point.x - x, point.y - y);
        if (distance < bestDistance && distance < reach + 4 * focus.getX(index)) {
          best = index;
          bestDistance = distance;
        }
      });
      return best;
    },
    /** Each star retracts its own rays as the next opens, even on a direct move between names. */
    setFocus(index: number | null, elapsed: number) {
      const amount = easeShare(elapsed, FOCUS_EASE);
      for (let i = 0; i < focus.count; i++) {
        const target = i === index ? 1 : 0;
        const current = focus.getX(i);
        if (current === target) continue;
        const next = current + (target - current) * amount;
        const settled = Math.abs(target - next) < 0.002;
        focus.setX(i, settled ? target : next);
        focus.needsUpdate = true;
        stirring ||= !settled;
      }
    },
    /** Screen positions of named frontier stars for the DOM labels, after the latest camera update; names hold their stars' resting places, so they stay steady while the stars wander and lean, and appear as each star ignites. */
    labels(): HeroLabel[] {
      camera.updateMatrixWorld();
      const scoped = clamp01(1 - scope * 1.6);
      return named.map(({ label, index }) => {
        const { rest, ignition } = placed[index]!;
        return {
          index,
          label,
          ...screenOf(rest),
          opacity: scoped * smoothstep((uniforms.intro.value - ignition - IGNITION_RISE) / 0.12),
        };
      });
    },
    /** Whether the flare or the pointer's pull is still settling, so the field keeps rendering until they rest. */
    settling() {
      return stirring;
    },
    update(frame: HeroFrame) {
      // The camera as last rendered, from which each mote's streak is measured.
      dustUniforms.previousView.value.copy(camera.matrixWorldInverse);
      dustUniforms.shutter.value =
        frame.elapsed > 0.1 ? 0 : SHUTTER / Math.max(frame.elapsed, 1 / 240);
      scope = smoothstep(frame.progress);
      uniforms.time.value = frame.time;
      uniforms.intro.value = frame.intro;
      // The planet falls away and dims as the camera tilts up and scopes into the sky; its curve tightens in the shader.
      const resting = restingHorizon();
      uniforms.horizon.value = resting + (SCOPED_HORIZON - resting) * scope ** 1.15;
      // Leave the rim dim by the time it passes behind the first research heading.
      uniforms.dawn.value = 1 - 0.92 * smoothstep(scope / 0.5);
      uniforms.scope.value = scope;
      // How far scoping has tightened the arc toward the limb: 1 at rest, reaching the limb before the pan carries it below the viewport.
      uniforms.shrink.value = (LIMB_RADIUS / PLANET_RADIUS) ** (1 - (1 - scope) ** 2.5);
      // Each region draws its own sky, where a leftover star would read as one of its models: the stars go out before the first region's name arrives, the motes by the hero's end.
      uniforms.starlight.value = 1 - smoothstep((frame.progress - 0.3) / 0.35);
      uniforms.motelight.value = 1 - smoothstep((frame.progress - 0.5) / 0.5);
      camera.position.z = CAMERA_DISTANCE - scope * 5;
      camera.rotation.x = scope * 0.16;
      camera.updateMatrixWorld();
      const settle = (ease: number) => easeShare(frame.elapsed, ease);
      const { pointer } = frame;
      const units = unitsPerPixel();
      // Motes follow a smoothed pointer, starting where it enters, and their lean fades out where it leaves.
      if (pointer != null) {
        pointerTarget.set(pointer.x, pointer.y);
        if (dustUniforms.pull.value < 0.01) dustUniforms.pointer.value.copy(pointerTarget);
        dustUniforms.pointer.value.lerp(pointerTarget, settle(POINTER_EASE));
      }
      const presence = pointer == null ? 0 : 1;
      dustUniforms.pull.value += (presence - dustUniforms.pull.value) * settle(POINTER_EASE * 2);
      stirring = Math.abs(presence - dustUniforms.pull.value) > 0.002;
      const drift = WANDER * smoothstep(frame.time) * units * (NEAR_DISTANCE / CAMERA_DISTANCE);
      dustUniforms.wander.value = drift;
      placed.forEach((star, index) => {
        let leanX = 0;
        let leanY = 0;
        if (pointer != null) {
          const at = screenOf(star.rest);
          const towardX = pointer.x - at.x;
          const towardY = pointer.y - at.y;
          const reach = Math.hypot(towardX, towardY) / GRAVITY_REACH;
          if (reach < 1) {
            const lean = (GRAVITY / GRAVITY_REACH) * star.proximity * (1 - reach) ** 2;
            leanX = towardX * lean;
            leanY = towardY * lean;
          }
        }
        star.pullX += (leanX - star.pullX) * settle(star.ease);
        star.pullY += (leanY - star.pullY) * settle(star.ease);
        stirring ||= Math.abs(leanX - star.pullX) + Math.abs(leanY - star.pullY) > 0.05;
        // Named stars stay close to their labels. Quiet the drift on focus without taking away the pull that brought the star within reach.
        const mobility = stars[index]!.label == null ? 1 : 0.38;
        const wander = drift * (1 - focus.getX(index));
        const wanderX = wander * Math.sin(frame.time * star.rateX + star.phaseX);
        const wanderY = wander * Math.sin(frame.time * star.rateY + star.phaseY);
        // The pull is measured on screen, so it converts at the star's distance from the camera as it now stands; at the hero camera's distance a star the camera has closed in on would be carried too far.
        const depth = -projected.copy(star.rest).applyMatrix4(camera.matrixWorldInverse).z;
        const pullScale = (units * depth) / CAMERA_DISTANCE;
        star.world.set(
          star.rest.x + mobility * (wanderX + star.pullX * pullScale),
          star.rest.y + mobility * (wanderY - star.pullY * pullScale),
          star.rest.z,
        );
        starPositions.setXYZ(index, star.world.x, star.world.y, star.world.z);
      });
      starPositions.needsUpdate = true;
    },
    dispose() {
      scene.remove(horizon, dust, starPoints);
      horizon.geometry.dispose();
      horizonMaterial.dispose();
      dustGeometry.dispose();
      dustMaterial.dispose();
      starGeometry.dispose();
      starMaterial.dispose();
    },
  };
}
