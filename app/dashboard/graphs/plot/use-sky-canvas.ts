"use client";

/**
 * Runs one WebGL layer of the dashboard's sky, a plot's stars or a section's horizon: it creates the renderer, redraws it when its scene changes, and keeps its slow light moving.
 * The canvas's parent carries `mark` while the layer draws, so the SVG's own horizon and stars step aside. The light theme and browsers without WebGL never set it and keep the SVG's drawing.
 */

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useModelAtlasTheme } from "../../../shared/theme";
import { useMediaQuery } from "../../../shared/use-media-query";
import { readSkyClock, skyPixelRatio } from "../../shared/sky-light";

type SkyCanvasRenderer<Scene> = {
  setScene: (scene: Scene, pixelRatio: number) => void;
  /** Draws one frame, `elapsed` seconds after the last, and reports whether something is still settling; Infinity settles it at once. */
  draw: (time: number, elapsed: number) => boolean;
  dispose: () => void;
};

// A saved image renders at twice its CSS size, so its sky draws at that density too.
const CAPTURE_PIXEL_RATIO = 2;

/**
 * Draws `scene` synchronously whenever it changes, so a saved image's redraw can copy the canvas in the same task.
 * Ambient motion runs every `ambientMs` and only while the canvas is on screen and the page is visible; a settling layer renders every frame, and reduced motion holds the sky still at time zero.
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

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (canvas == null || !dark) return;
    let created: SkyCanvasRenderer<Scene> | null = null;
    const prepare = () => {
      created = create(canvas);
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

  const live = renderer != null && scene != null;
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (canvas == null) return;
    if (renderer != null && scene != null) {
      const capturing = canvas.closest('[data-capture-layout="artifact"]') != null;
      renderer.setScene(scene, capturing ? CAPTURE_PIXEL_RATIO : skyPixelRatio("chart"));
      renderer.draw(still ? 0 : readSkyClock(performance.now()), still || capturing ? Infinity : 0);
    }
    canvas.parentElement?.toggleAttribute(mark, live);
  }, [renderer, scene, still, live, mark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (renderer == null || !live || still || canvas == null) return;
    let frame = 0;
    let visible = false;
    let settling = true;
    let last = performance.now();
    const tick = (now: number) => {
      frame = 0;
      if (!visible || document.hidden) return;
      if (settling || now - last >= ambientMs) {
        settling = renderer.draw(readSkyClock(now), (now - last) / 1000);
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
    document.addEventListener("visibilitychange", resume);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", resume);
      cancelAnimationFrame(frame);
    };
  }, [renderer, live, still, ambientMs]);

  return { canvasRef, live };
}
