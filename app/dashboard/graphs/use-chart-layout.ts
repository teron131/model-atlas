"use client";

/** Measure dashboard chart widths and follow the shared compact-layout breakpoint, except while a saved image redraws a surface's plots at the image's own width. */

import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

import { useMediaQuery } from "../../shared/use-media-query";

export const COMPACT_CHART_MEDIA_QUERY = "(max-width: 820px)";
// The staged copy has already dropped excluded sections such as Timeline's Labs.
const CAPTURE_PLOT_SELECTOR = "[data-capture-plot]:not([data-capture-exclude] *)";

/** How far the surface around a plot reaches past its left, right, and top edges, in CSS pixels, for a sky that fills it. */
export type Bleed = { left: number; right: number; top: number };

// Set only inside `redrawPlotsForCapture`: the plots under `root` draw at `width` with the full layout, and each host's sky reaches the image's edges.
let capturePlot: { root: HTMLElement; width: number; bleeds: Map<Element, Bleed> } | null = null;
const capturePlotListeners = new Set<() => void>();

/**
 * Match SVG coordinates to displayed pixels so resizing reflows the plot without scaling its typography; `compact` follows the shared compact-chart boundary.
 * Spread `plotHost` onto the plot's host element: it carries the measuring ref and the mark a saved image finds the plot by.
 */
export function useChartLayout(maxWidth: number) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(maxWidth);
  useLayoutEffect(() => {
    if (!host) return;
    const measure = () => {
      const measured = Math.min(maxWidth, host.clientWidth);
      if (measured > 0) setWidth(measured);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [host, maxWidth]);
  const captureWidth = useSyncExternalStore(
    subscribeCapturePlot,
    () => (host != null && capturePlot?.root.contains(host) ? capturePlot.width : null),
    () => null,
  );
  const compact = useMediaQuery(COMPACT_CHART_MEDIA_QUERY);
  return {
    plotHost: { ref: setHost, "data-capture-plot": true },
    width: Math.min(maxWidth, captureWidth ?? width),
    compact: compact && captureWidth == null,
  };
}

/** The image's margins around the plot that holds `mark`, while a saved image redraws it; `null` otherwise. */
export function useCaptureBleed(mark: Element | null): Bleed | null {
  return useSyncExternalStore(
    subscribeCapturePlot,
    () => {
      const host = capturePlot == null ? null : mark?.closest(CAPTURE_PLOT_SELECTOR);
      return host == null ? null : (capturePlot?.bleeds.get(host) ?? null);
    },
    () => null,
  );
}

/**
 * Redraw the plots of `live` for its copy staged as a saved image, instead of magnifying the page's plots: they draw at the staged plots' width with the full layout for one synchronous render, their marks and sky pixels replace the staged copies, and the page returns to its own layout before the browser paints.
 * `live` carries the image's layout mark for that render, so labels are measured at the type sizes the image sets them in.
 */
export function redrawPlotsForCapture(staged: HTMLElement, live: HTMLElement): void {
  const plots = live.querySelectorAll(CAPTURE_PLOT_SELECTOR);
  const stagedPlots = staged.querySelectorAll(CAPTURE_PLOT_SELECTOR);
  if (stagedPlots.length === 0 || plots.length !== stagedPlots.length) return;
  live.dataset.captureLayout = "artifact";
  setCapturePlot({
    root: live,
    width: stagedPlots[0]!.clientWidth,
    bleeds: new Map(
      Array.from(plots, (plot, index) => [plot, marginsWithin(staged, stagedPlots[index]!)]),
    ),
  });
  stagedPlots.forEach((host, index) => {
    const plot = plots[index]!;
    host.replaceChildren(...Array.from(plot.children, (mark) => mark.cloneNode(true)));
    // A cloned canvas comes out blank, so a chart's sky is copied in while its redraw is still in the drawing buffer.
    const skies = plot.querySelectorAll("canvas");
    host.querySelectorAll("canvas").forEach((copy, sky) => {
      const source = skies[sky];
      const context = copy.getContext("2d");
      if (source == null || context == null) return;
      // A plot's stars stay transparent around their light, so the horizon or the lines beneath them show.
      if (!source.hasAttribute("data-light")) {
        context.fillStyle = surfaceBehind(source);
        context.fillRect(0, 0, copy.width, copy.height);
      }
      context.drawImage(source, 0, 0);
      // Freeze the sky in the staging document. Otherwise html-to-image moves its canvas snapshot between documents and can interrupt its own decode.
      const image = copy.ownerDocument.createElement("img");
      image.className = copy.className;
      image.style.cssText = copy.style.cssText;
      image.src = copy.toDataURL();
      copy.replaceWith(image);
    });
  });
  delete live.dataset.captureLayout;
  setCapturePlot(null);
}

function marginsWithin(surface: Element, host: Element): Bleed {
  const outer = surface.getBoundingClientRect();
  const inner = host.getBoundingClientRect();
  const { paddingTop } = window.getComputedStyle(host);
  return {
    left: inner.left - outer.left,
    right: outer.right - inner.right,
    top: inner.top + parseFloat(paddingTop) - outer.top,
  };
}

function surfaceBehind(element: Element): string {
  for (let node = element.parentElement; node != null; node = node.parentElement) {
    const color = window.getComputedStyle(node).backgroundColor;
    if (color !== "transparent" && color !== "rgba(0, 0, 0, 0)") return color;
  }
  return "transparent";
}

function setCapturePlot(next: typeof capturePlot): void {
  capturePlot = next;
  flushSync(() => {
    for (const listener of capturePlotListeners) listener();
  });
}

function subscribeCapturePlot(listener: () => void) {
  capturePlotListeners.add(listener);
  return () => {
    capturePlotListeners.delete(listener);
  };
}
