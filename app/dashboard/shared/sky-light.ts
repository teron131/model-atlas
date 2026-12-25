/**
 * What the hero and the charts' WebGL layers share: the sky's colours and light, how that light eases, and its one animation clock.
 * Chart stars have defined edges so nearby results stay distinct.
 */

// A star's sprite spans this many times its size; frontier sprites span more to hold their rays.
export const STAR_SPRITE = 3;
export const FRONTIER_SPRITE = 7;
// Time constant, in seconds, of the light that follows the pointer: the explored star's flare, and the dimming of the stars and the edge around it.
export const FOCUS_EASE = 0.08;

// Includes `grainHash`, a per-point hash to [0, 1), `valueNoise`, which blends it smoothly between whole points, and `dither`, which every sky adds to its final colour.
export const GRAIN_GLSL = /* glsl */ `
float grainHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(grainHash(i), grainHash(i + vec2(1.0, 0.0)), u.x),
    mix(grainHash(i + vec2(0.0, 1.0)), grainHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// An 8-bit canvas has only a few dozen levels for a dark sky, so its gradients would step into visible contour bands; noise of up to one level either way breaks the steps up into an even grain.
float dither(vec2 pixel) {
  return (grainHash(pixel + 17.0) + grainHash(pixel + 59.0) - 1.0) / 255.0;
}
`;

// The horizon's colours: the deep sky's cobalt near the rim and its night far above, the planet's dark body, the hero's amber, and the rim's light, which shifts from cobalt through violet to rose as `t` runs from 0 to 1.
export const HORIZON_LIGHT_GLSL = /* glsl */ `
const vec3 SKY_NEAR = vec3(0.05, 0.09, 0.38);
const vec3 SKY_DEEP = vec3(0.006, 0.01, 0.045);
const vec3 PLANET_BODY = vec3(0.008, 0.01, 0.03);
const vec3 AMBER = vec3(1.0, 0.39, 0.06);

vec3 horizonLight(float t) {
  vec3 light = mix(vec3(0.42, 0.56, 1.0), vec3(0.64, 0.44, 1.0), smoothstep(0.1, 0.6, t));
  return mix(light, vec3(1.0, 0.56, 0.72), smoothstep(0.55, 1.0, t));
}
`;

// A star's slow twinkle at two beating rates, so no two stars pulse alike; expects a `time` uniform in seconds.
export const TWINKLE_GLSL = /* glsl */ `
float twinkle(float seed) {
  return 0.86 + 0.09 * sin(time * (1.1 + seed * 2.0) + seed * 50.0) + 0.05 * sin(time * (2.7 + seed * 3.1) + seed * 23.0);
}
`;

// Charts lay their light over the page, so it carries its brightest channel as its opacity: a browser may drop colour brighter than its opacity, as Safari's engine does. Light (0.5, 0.25, 0) → opacity 0.5.
export const PAGE_LIGHT_GLSL = /* glsl */ `
vec4 pageLight(vec3 light) {
  return vec4(light, max(light.r, max(light.g, light.b)));
}
`;

// The hero's model stars and every sky's faint points share one light profile, measured in radii of a plain star.
export const STAR_LIGHT_GLSL = /* glsl */ `
vec3 starLight(vec3 tint, float r) {
  float core = exp(-r * r * 60.0);
  float corona = exp(-r * r * 10.0);
  float halo = exp(-r * 3.4);
  return mix(tint, vec3(1.0), 0.6) * core * 1.5 + tint * (corona * 0.45 + halo * 0.12);
}
`;

// Frontier roles add long rays whose tips disperse red beyond blue and along which light runs slowly outward.
// Expects `STAR_SPRITE` and `FRONTIER_SPRITE` defined to the constants above, and the vertex stage to fill every varying below.
export const STAR_FRAGMENT = /* glsl */ `
uniform float time;
varying vec3 vTint;
varying float vSize;
#ifdef CHART_STARS
${PAGE_LIGHT_GLSL}
#else
varying float vSpan;
${STAR_LIGHT_GLSL}
#endif
varying float vGlow;
varying float vFlash;
varying float vFrontier;
varying float vRays;
varying float vSeed;

vec3 ray(vec2 q) {
  float along = abs(q.x) / max(vRays, 0.001);
  vec3 taper = pow(clamp(1.0 - along / vec3(1.0, 0.9, 0.8), 0.0, 1.0), vec3(1.6));
  float offset = abs(q.y) * vSize * 0.5;
  return taper * (exp(-offset * (1.5 + 1.5 * along)) + 0.18 * exp(-offset * 0.45));
}

void main() {
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  // Measure the disc in a plain star's units, so extending the rays leaves the core sharp.
#ifdef CHART_STARS
  float span = mix(1.0, FRONTIER_SPRITE / STAR_SPRITE, vFrontier);
#else
  float span = vSpan;
#endif
  float r = length(q) * span;
#ifdef CHART_STARS
  // A one-device-pixel edge keeps neighbouring scores distinct. Stars with rays taper into four points.
  vec2 p = abs(q) * span;
  float shape = mix(r, 0.68 * (p.x + p.y) + 3.0 * p.x * p.y, vFrontier);
  const float radius = 0.11;
  float core = clamp(0.5 + (radius - shape) * vSize / (2.0 * span), 0.0, 1.0);
  float glint = 1.0 - smoothstep(0.0, radius, r);
  float corona = exp(-r * r * 23.0);
  vec3 colour = (vTint + 0.38 + 0.6 * glint) * core + vTint * corona * 0.58;
#else
  vec3 colour = starLight(vTint, r);
#endif
  colour += mix(vTint, vec3(1.0), 0.5) * exp(-r * r * 3.0) * vFlash * 0.9;
  float run = 0.85 + 0.15 * sin(length(q) * 16.0 - time * 1.4 + vSeed * 6.283);
  colour += mix(vec3(0.9, 0.94, 1.0), vTint, 0.3) * (ray(q) + ray(q.yx)) * run * vFrontier * 0.75;
  colour *= vGlow * smoothstep(1.0, 0.75, length(q));
#ifdef CHART_STARS
  gl_FragColor = pageLight(colour);
#else
  gl_FragColor = vec4(colour, 1.0);
#endif
}
`;

// A gap between frames longer than this, such as a hidden tab, moves the sky on by this much only, so motion resumes where it stopped instead of jumping ahead.
const MAX_STEP_MS = 80;
let clockSeconds = 0;
let clockAt = 0;

/**
 * Seconds on the page's one sky clock, which the hero and every chart layer read.
 * `now` is a frame timestamp from `requestAnimationFrame` or `performance.now()`; the first reader at a new timestamp advances the clock, so every sky drawn in one frame reads the same time, and it stands still while no sky reads it.
 */
export function readSkyClock(now: number): number {
  if (now > clockAt) {
    clockSeconds += frameSeconds(clockAt, now);
    clockAt = now;
  }
  return clockSeconds;
}

export function restartSkyClock(now: number) {
  clockSeconds = 0;
  clockAt = now;
}

/** The seconds a sky moves on between the frames at `last` and `now`. */
export function frameSeconds(last: number, now: number): number {
  return Math.min(now - last, MAX_STEP_MS) / 1000;
}

/** The share of the way to its goal that a light with the time constant `ease` goes in `elapsed`, both in one unit of time, all of it for Infinity. */
export function easeShare(elapsed: number, ease: number): number {
  return 1 - Math.exp(-elapsed / ease);
}

/** The full-width hero caps its frame cost earlier than charts, whose small marks sit beside sharp SVG lines. */
export function skyPixelRatio(surface: "hero" | "chart" = "hero"): number {
  return Math.min(window.devicePixelRatio || 1, surface === "chart" ? 2 : 1.5);
}

// Light ink, since a sky is dark wherever it draws.
const SKY_INK = "#eef2ff";

/** A provider chart colour as a star's hex tint; a theme-dependent colour, such as OpenAI's ink, becomes the sky's ink. */
export function skyTint(color: string): string {
  return color.startsWith("#") ? color : SKY_INK;
}

/** Stable unit value for a model key, so a star keeps its place and rhythm across reloads and filter changes. */
export function hashUnit(key: string) {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index++) {
    hash = Math.imul(hash ^ key.charCodeAt(index), 16777619);
  }
  return (hash >>> 0) / 4294967296;
}
