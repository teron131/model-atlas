"use client";

/**
 * Runs one WebGL layer of the dashboard's sky, a plot's stars or a section's horizon: it creates the renderer, redraws it when its scene changes, brings up its light when the reader first reaches it, and keeps that light slowly moving.
 * The canvas's parent carries `mark` while the layer draws, so the SVG's own horizon and stars step aside. The light theme and browsers without WebGL never set it and keep the SVG's drawing.
 */

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useModelAtlasTheme } from "../../../shared/theme";
import { useMediaQuery } from "../../../shared/use-media-query";
import { frameSeconds, readSkyClock, skyPixelRatio } from "../../shared/sky-light";

type SkyCanvasRenderer<Scene> = {
  context: WebGLRenderingContext | WebGL2RenderingContext;
  setScene: (scene: Scene, pixelRatio: number) => void;
  /** Draws one frame, `elapsed` seconds after the last and `dawn` of the way from the light it waits in, 0, to its full light, 1, and reports whether something is still settling; an `elapsed` of Infinity settles it at once. */
  draw: (time: number, elapsed: number, dawn: number) => boolean;
  dispose: () => void;
};

// A saved image renders at twice its CSS size, so its sky draws at that density too.
const CAPTURE_PIXEL_RATIO = 2;
// A plot dawns once its top stands this share of the window above the window's foot, high enough for the reader to see it happen.
const DAWN_HEIGHT = 0.24;
const DAWN_SECONDS = 2.2;

/**
 * Draws `scene` synchronously whenever it changes, so a saved image's redraw can copy the canvas in the same task.
 * Ambient motion runs every `ambientMs` and only while the canvas is on screen and the page is visible; a settling layer renders every frame, and reduced motion holds the sky still at time zero and in full light.
 *
 * A plot still below the reader waits in low light and dawns once when they reach it. Scrolling only starts the dawn, so it never stands half risen where they stop; one that mounts in view, as a switched chart does, is already lit.
 */
export function useSkyCanvas<Scene>({
  create,
  scene,
  mark,
  ambientMs,
}: {
  /** Must keep one identity across renders. */
  create: (canvas: HTMLCanvasElement) => SkyCanvasRenderer<Scene> | null;
  /** `null` until the caller has measured what to draw. */
  scene: Scene | null;
  mark: "data-sky" | "data-horizon";
  ambientMs: number;
}): { canvasRef: RefObject<HTMLCanvasElement | null>; live: boolean } {
  const dark = useModelAtlasTheme() === "dark";
  const still = useMediaQuery("(prefers-reduced-motion: reduce)");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderer, setRenderer] = useState<SkyCanvasRenderer<Scene> | null>(null);
  const dawnRef = useRef(1);
  // Set by a new scene, so the next frame draws without waiting out the ambient interval.
  const settlingRef = useRef(true);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (canvas == null || !dark) return;
    let created: SkyCanvasRenderer<Scene> | null = null;
    const prepare = () => {
      created = create(canvas);
      const stage = canvas.parentElement!;
      dawnRef.current =
        stage.getBoundingClientRect().top > window.innerHeight - dawnHeight(stage) ? 0 : 1;
      setRenderer(created);
    };
    // A restored context has lost every shader and buffer. Keep the SVG until the replacement has drawn.
    const lose = (event: Event) => {
      event.preventDefault();
      created = null;
      setRenderer(null);
    };
    canvas.addEventListener("webglcontextlost", lose);
    canvas.addEventListener("webglcontextrestored", prepare);
    prepare();
    return () => {
      canvas.removeEventListener("webglcontextlost", lose);
      canvas.removeEventListener("webglcontextrestored", prepare);
      created?.dispose();
      setRenderer(null);
    };
  }, [create, dark]);

  // A browser keeps about sixteen contexts and drops the oldest for a new one, so a canvas gives its own back when it leaves the page: closed cards would otherwise put out the hero and the charts.
  // A canvas that stays, as when the theme changes, keeps its context, since a canvas never gets a second one.
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      if (canvas?.isConnected === false) {
        renderer?.context.getExtension("WEBGL_lose_context")?.loseContext();
      }
    };
  }, [renderer]);

  const live = renderer != null && scene != null;
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (canvas == null) return;
    if (renderer != null && scene != null) {
      const capturing = canvas.closest('[data-capture-layout="artifact"]') != null;
      const settled = still || capturing;
      renderer.setScene(scene, capturing ? CAPTURE_PIXEL_RATIO : skyPixelRatio("chart"));
      renderer.draw(
        still ? 0 : readSkyClock(performance.now()),
        settled ? Infinity : 0,
        settled ? 1 : dawnRef.current,
      );
      settlingRef.current = true;
    }
    canvas.parentElement?.toggleAttribute(mark, live);
  }, [renderer, scene, still, live, mark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (renderer == null || !live || still || canvas == null) return;
    let frame = 0;
    let visible = false;
    let reached = dawnRef.current > 0;
    let last = performance.now();
    const tick = (now: number) => {
      frame = 0;
      if (!visible || document.hidden) return;
      const dawning = reached && dawnRef.current < 1;
      if (settlingRef.current || dawning || now - last >= ambientMs) {
        const elapsed = frameSeconds(last, now);
        if (dawning) dawnRef.current = Math.min(1, dawnRef.current + elapsed / DAWN_SECONDS);
        settlingRef.current = renderer.draw(readSkyClock(now), elapsed, dawnRef.current);
        last = now;
      }
      frame = requestAnimationFrame(tick);
    };
    const resume = () => {
      if (frame === 0 && visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      resume();
    });
    observer.observe(canvas);
    // The stage and not the canvas, whose sky starts well above its plot, so a plot's horizon and its stars dawn together.
    const stage = canvas.parentElement!;
    const arrival = new IntersectionObserver(
      ([entry]) => {
        reached ||= entry?.isIntersecting ?? false;
      },
      { rootMargin: `0px 0px -${Math.round(dawnHeight(stage))}px 0px` },
    );
    arrival.observe(stage);
    document.addEventListener("visibilitychange", resume);
    return () => {
      observer.disconnect();
      arrival.disconnect();
      document.removeEventListener("visibilitychange", resume);
      cancelAnimationFrame(frame);
    };
  }, [renderer, live, still, ambientMs]);

  return { canvasRef, live };
}

/** How far above the window's foot a plot's top must stand to dawn: no more than half the plot, since a short one at the end of a sheet never rises further. */
function dawnHeight(stage: HTMLElement) {
  return Math.min(window.innerHeight * DAWN_HEIGHT, stage.offsetHeight / 2);
}
