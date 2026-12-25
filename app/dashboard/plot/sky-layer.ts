/** What a chart's two WebGL layers, its stars and its horizon, share beyond the sky's light: the flight that moves both from one view to the next, and how each fits its canvas and compiles its shaders. */

import { smoothstep } from "../../../src/model-atlas/math-utils";

const TRAVEL_SECONDS = 0.8;

/** The same flight for what the page draws beside a canvas; this curve is `smoothstep`, which times the canvases. */
export const TRAVEL_TIMING = {
  duration: TRAVEL_SECONDS * 1000,
  easing: "cubic-bezier(0.3333, 0, 0.6667, 1)",
} as const;

/** Times one layer's flight from a chart's last view to its new one, so a plot's stars and its horizon, each on a canvas of its own, move together. */
export function createTravel() {
  let progress = 1;
  return {
    start() {
      progress = 0;
    },
    /** How far the flight has come, from 0 at the last view to 1 at rest in this one. */
    share: () => smoothstep(progress),
    /** Moves on by `elapsed` seconds, or to the end for Infinity, and reports whether the flight still runs. */
    advance(elapsed: number): boolean {
      progress = Math.min(1, progress + elapsed / TRAVEL_SECONDS);
      return progress < 1;
    },
  };
}

/** Whether a layer flies from the scene it shows to `next`: only between two named views. */
export function changesView(
  shown: { view: string | null } | null,
  next: { view: string | null },
): boolean {
  return shown?.view != null && next.view != null && shown.view !== next.view;
}

/** Size `canvas` to cover `width` by `height` CSS pixels, leaving it alone where it already does, since setting a canvas's size clears it. */
export function fitCanvas(
  canvas: HTMLCanvasElement,
  { width, height }: { width: number; height: number },
  pixelRatio: number,
) {
  const pixels = (length: number) => Math.max(1, Math.round(length * pixelRatio));
  if (canvas.width !== pixels(width)) canvas.width = pixels(width);
  if (canvas.height !== pixels(height)) canvas.height = pixels(height);
}

/** The attributes a buffer packs one after another for each of its marks: each one's name in the shader and how many numbers it takes. */
type PackedFields = readonly (readonly [name: string, count: number])[];

/** How many numbers a buffer holds for one mark. */
export function packedLength(fields: PackedFields): number {
  return fields.reduce((sum, [, count]) => sum + count, 0);
}

export type SkyProgram = ReturnType<typeof linkProgram>;

/** Compile and link one of a layer's shader pairs, each led by the declarations in `header`. */
export function linkProgram(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  { header, vertex, fragment }: { header: string; vertex: string; fragment: string },
) {
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, header + source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(`Sky shader failed to compile: ${gl.getShaderInfoLog(shader)}`);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(`Sky shader failed to link: ${gl.getProgramInfoLog(program)}`);
  const uniforms = new Map<string, WebGLUniformLocation | null>();
  const attributes = new Map<string, number>();
  return {
    program,
    // A uniform the compiler dropped has no location, and setting it is a no-op.
    uniform(name: string) {
      if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program, name));
      return uniforms.get(name) ?? null;
    },
    /** Read the bound buffer's floats into the attributes in `fields`. */
    readBuffer(fields: PackedFields) {
      const stride = packedLength(fields);
      let offset = 0;
      for (const [name, count] of fields) {
        if (!attributes.has(name)) attributes.set(name, gl.getAttribLocation(program, name));
        const location = attributes.get(name)!;
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, count, gl.FLOAT, false, stride * 4, offset * 4);
        offset += count;
      }
    },
  };
}
