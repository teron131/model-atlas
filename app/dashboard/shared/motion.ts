/** How a drawing gets from the state the reader last saw to the one that replaces it: a line or a row glides to its new place, and what has no old place to come from fades in. */

import { type RefObject, useLayoutEffect, useRef, useState } from "react";

import { easeOut } from "../../../src/model-atlas/math-utils";
import { prefersReducedMotion } from "../../shared/use-media-query";

/** The curve `useGlide` moves a drawing with, for what the browser moves beside one. */
export const GLIDE_EASING = "cubic-bezier(0.33, 1, 0.68, 1)";
/** How long rows take to reach a new order, and a chart's lines to grow when it opens. */
export const REORDER_MS = 700;
/** How long a line takes to follow the pointer to another model, short enough that the reading never waits for it. */
export const FOLLOW_MS = 320;

/**
 * `target` as it should be drawn now: when `change` changes, `between` mixes it from what was last drawn, even mid-glide, and any other new target, such as a resize, is drawn at once.
 * With `opens` a drawing also glides in when it first appears, and `between` then gets `null` to start from.
 */
export function useGlide<T>({
  target,
  change,
  ms,
  opens = false,
  between,
}: {
  target: T;
  change: string;
  ms: number;
  opens?: boolean;
  /** `share` runs from 0 at `from` to 1 at `to`. */
  between: (from: T | null, to: T, share: number) => T;
}): T {
  const [glide, setGlide] = useState<{ from: T | null; share: number } | null>(null);
  const shown = glide == null ? target : between(glide.from, target, glide.share);
  const drawn = useRef<{ change: string; shown: T } | null>(null);
  useLayoutEffect(() => {
    // The same change again is React's second mount in development, which opens the drawing over.
    const from = drawn.current == null || drawn.current.change === change ? null : drawn.current;
    if ((from == null && !opens) || prefersReducedMotion()) return;
    const start = { from: from?.shown ?? null, share: 0 };
    setGlide(start);
    let began: number | null = null;
    let frame = requestAnimationFrame(function step(now) {
      // Timed from the first frame, since drawing the change itself can hold that one back.
      began ??= now;
      const progress = (now - began) / ms;
      setGlide(progress < 1 ? { ...start, share: easeOut(progress) } : null);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(frame);
      setGlide(null);
    };
  }, [change, ms, opens]);
  // Kept after the effect above has read it, so the next change starts from this drawing.
  useLayoutEffect(() => {
    drawn.current = { change, shown };
  });
  return shown;
}

const FADE_TIMING: KeyframeAnimationOptions = { duration: 260, easing: "ease" };

/**
 * Fades in what a choice has just put on the page.
 * Only `element` fades, since the browser's own view transitions fade the whole page: they restyle every element twice, once in the middle of a chart's flight, which stops it, and hold a still picture over its start.
 */
export function fadeIn(element: Element, timing = FADE_TIMING) {
  if (prefersReducedMotion()) return;
  element.animate([{ opacity: 0, offset: 0 }], timing);
}

/** Fades the element of the returned ref in whenever `change` changes, and not when it first appears. */
export function useFadeOnChange<T extends Element>(change: unknown): RefObject<T | null> {
  const ref = useRef<T>(null);
  const shown = useRef(change);
  useLayoutEffect(() => {
    if (shown.current === change) return;
    shown.current = change;
    if (ref.current != null) fadeIn(ref.current);
  }, [change]);
  return ref;
}

/** The value `share` of the way from `from` to `to`, or `to` where there was nothing before. */
export function mix(from: number | undefined, to: number, share: number): number {
  return from == null ? to : from + (to - from) * share;
}
