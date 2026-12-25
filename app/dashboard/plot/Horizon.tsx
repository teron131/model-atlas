"use client";

/**
 * The planet edge behind a dashboard section: WebGL lights it, and an SVG drawing of the same edge stands in for the light theme and for browsers without WebGL 2.
 * A section owns no box: its canvas spans the window, its data draws the lit edge, and the page's ground carries on beneath the plot, so the component also tells the section where that ground begins.
 * Coordinates are those of the plot stage it is placed in, which it measures against the window and the section.
 */

import { useId, useLayoutEffect, useMemo, useState } from "react";

import { clamp, monotoneCurve } from "../../../src/model-atlas/math-utils";
import { mix, useFadeOnChange } from "../shared/motion";
import { hashUnit } from "../shared/sky-light";
import { type PlotBounds, type RimPoint, type ScreenPoint, stableSvgNumber } from "./geometry";
import {
  createHorizonRenderer,
  type HorizonScene,
  REFERENCE_PLOT_HEIGHT,
} from "./horizon-renderer";
import { type Bleed, useCaptureBleed } from "./use-chart-layout";
import { useSkyCanvas } from "./use-sky-canvas";

import styles from "./plot.module.css";

// The edge's light drifts so slowly that a few frames a second carry it.
const AMBIENT_FRAME_MS = 1000 / 12;
// A section's sky starts this far above the section, inside the gap, so it fades in over the ground of the one before.
const SKY_LEAD = 130;
// The canvas carries the planet this far below the plot's foot before the section's plain ground takes over.
const FOOT_LAP = 40;
// Far enough outside any window to close the planet's outline out of sight.
const FAR = 4000;

// An upright edge's sky starts this far above the point where it leaves the window's side, to be at full light by its first star.
const UPRIGHT_LEAD = 100;
// The SVG drawing of an upright edge comes in from the window's side this far below that point.
const UPRIGHT_DROP = 105;
// Below its last star an upright edge sinks away over this height.
const SINK = 104;
// The sky of a section's inner horizon starts this far above its own plot, fading in over the planet of the horizon before.
const INNER_SKY = 210;

// A tight halo over a broader glow lets the light fade continuously into the open sky.
const HORIZON_SKY = [
  { width: 7, blur: 5 },
  { width: 22, blur: 18 },
] as const;
// The SVG edge is drawn this far past the plot, enough to reach the sides of a window twice the plot's width.
const DRAWN_MARGIN = 900;
// A tight halo keeps the rim luminous without widening it.
const HORIZON_HALO = { width: 3, blur: 2.5 } as const;

type HorizonProps = {
  /** The stage's width, which a saved image sets apart from the page's. */
  width: number;
  /** Dims the edge while another selection owns the chart's emphasis. */
  muted?: boolean;
  /** Whether the edge is changing shape on every frame, as in a replay. */
  moving?: boolean;
  /** Where the chart's own dots stand free in the open sky, which the sky's faint stars leave clear. */
  clearing?: PlotBounds;
  /** What the edge measures, as its plot's `SkyPlotScene` names it, so the edge and the stars on it move to a new view together. */
  view?: string;
} & (
  | {
      /** `window` lays the edge across the whole window over the planet; `plot` keeps it inside a plot on a panel. */
      across: "window" | "plot";
      /** The lit edge in ascending x. */
      rim: readonly RimPoint[];
      /** The star the light gathers around. */
      leader: ScreenPoint | null;
      bounds: PlotBounds;
      /** A further horizon in a section, which leaves the section's ground to the first and opens a sky of its own over it. */
      inner?: boolean;
    }
  | {
      /** Stands the edge upright with the planet on its left: it leaves the window's right side at height `from` and passes through `stars`, topmost first. */
      stars: readonly ScreenPoint[];
      from: number;
      /** Keeps the edge inside a card, whose side it then leaves from in place of the window's. */
      within?: PlotBounds;
      /** Carries the sky this much further below its last star, for a caller that moves the edge with a scroll and fades its foot itself. */
      reach?: number;
    }
);

export function Horizon(props: HorizonProps) {
  const { muted = false, moving = false, clearing = null, view = null, width } = props;
  const within = "stars" in props ? props.within : undefined;
  const container =
    within != null ? "card" : "across" in props && props.across === "plot" ? "plot" : undefined;
  const contained = container != null;
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const pageBleed = usePageBleed(contained ? null : canvas);
  const captureBleed = useCaptureBleed(canvas);
  const bleed = contained ? NO_BLEED : (captureBleed ?? pageBleed);
  const seed = hashUnit(useId());
  // The SVG edge cannot bend from one shape into another as the canvas does.
  const drawingRef = useFadeOnChange<SVGSVGElement>(view);
  const shape = JSON.stringify({ ...props, bleed });
  const scene = useMemo<HorizonScene | null>(() => {
    if (bleed == null) return null;
    const common = { muted, contained, moving, clearing, view, seed };
    if ("stars" in props) {
      const { stars, from, reach = 0 } = props;
      const lowest = stars.at(-1);
      if (lowest == null) return null;
      const right = Math.ceil(width + bleed.right);
      const bottom = within?.bottom ?? Math.round(lowest.y + SINK + reach);
      const rim = [...uprightRim(stars, { right, from }), ...sinkingTail(stars, bottom)];
      return {
        ...common,
        area: within ?? {
          left: Math.floor(rim.at(-1)!.x) - 4,
          right,
          top: Math.round(from - UPRIGHT_LEAD),
          bottom,
        },
        rim,
        close: [
          { x: -FAR, y: bottom + FAR },
          { x: -FAR, y: from - FAR },
          { x: right + FAR, y: from - FAR },
        ],
        upright:
          within == null
            ? { top: from - 60, bottom: lowest.y + 250 }
            : { top: from, bottom: within.bottom },
        leader: stars[0]!,
      };
    }
    const { rim, leader, bounds, inner = false } = props;
    const first = rim[0];
    const last = rim.at(-1);
    if (first == null || last == null) return null;
    return {
      ...common,
      rim,
      leader,
      area: contained
        ? bounds
        : {
            left: -Math.ceil(bleed.left),
            right: Math.ceil(width + bleed.right),
            // A saved image starts at the section's top, so its sky starts a full fade above it.
            top: inner ? -INNER_SKY : -Math.ceil(bleed.top + SKY_LEAD),
            bottom: Math.round(bounds.bottom) + FOOT_LAP,
          },
      close: [
        { x: last.x, y: bounds.bottom + FAR },
        { x: first.x, y: bounds.bottom + FAR },
      ],
      upright: null,
    };
    // The props are plain geometry that callers rebuild on every render, so their values and not their identities say when to redraw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape]);
  const { canvasRef, live } = useSkyCanvas({
    create: createHorizonRenderer,
    scene,
    mark: "data-horizon",
    ambientMs: AMBIENT_FRAME_MS,
  });
  useLayoutEffect(() => setCanvas(canvasRef.current), [canvasRef]);
  const ground =
    live && "bounds" in props && !contained && !props.inner && pageBleed != null
      ? pageBleed.top + Math.round(props.bounds.bottom)
      : null;
  useLayoutEffect(() => {
    const region = canvas?.closest<HTMLElement>("[data-region]");
    if (region == null || ground == null) return;
    region.style.setProperty("--ground-from", `${ground}px`);
    region.style.setProperty("--ground-rise", "0px");
    return () => {
      region.style.removeProperty("--ground-from");
      region.style.removeProperty("--ground-rise");
    };
  }, [canvas, ground]);
  const area = scene?.area;
  return (
    <>
      <canvas
        ref={canvasRef}
        className={styles.horizonCanvas}
        data-contained={container}
        style={
          area == null
            ? undefined
            : {
                left: area.left,
                top: area.top,
                width: area.right - area.left,
                height: area.bottom - area.top,
              }
        }
        aria-hidden="true"
      />
      <svg
        ref={drawingRef}
        className={
          muted ? `${styles.horizonDrawing} ${styles.horizonMuted}` : styles.horizonDrawing
        }
        aria-hidden="true"
      >
        {"stars" in props ? (
          within == null ? (
            <DrawnUprightEdge stars={props.stars} top={props.from + UPRIGHT_DROP} side={width} />
          ) : (
            <DrawnCardEdge stars={props.stars} from={props.from} side={width} />
          )
        ) : (
          <DrawnEdge rim={props.rim} bounds={props.bounds} contained={contained} />
        )}
      </svg>
    </>
  );
}

const NO_BLEED: Bleed = { left: 0, right: 0, top: 0 };

/** The upright edge down to its last star: a curve in from the window's side and steps through every star. */
function uprightRim(
  stars: readonly ScreenPoint[],
  { right, from }: { right: number; from: number },
): RimPoint[] {
  const first = stars[0]!;
  const last = stars.at(-1)!;
  const side = right + 60;
  const entry = Array.from({ length: 24 }, (_, step) => {
    const t = step / 24;
    return {
      x: side + (first.x - side) * (1 - (1 - t) ** 1.7),
      y: from + (first.y - from) * t,
    };
  });
  const xAt = monotoneCurve(stars.map(({ x, y }) => [y, x]));
  const steps = Math.min(76, (stars.length - 1) * 8);
  const through =
    stars.length < 2
      ? [first]
      : Array.from({ length: steps + 1 }, (_, step) => {
          const y = first.y + ((last.y - first.y) * step) / steps;
          return { x: xAt(y), y };
        });
  return [...entry, ...through].map((point) => ({ ...point, level: 1 }));
}

/** Below the last star the edge carries its lean a little further and turns upright, running past the canvas's foot, with its points closest where it still bends. */
function sinkingTail(stars: readonly ScreenPoint[], bottom: number): RimPoint[] {
  const last = stars.at(-1)!;
  const before = stars.at(-2);
  const lean =
    before == null ? 0.3 : clamp((before.x - last.x) / (last.y - before.y || 1), 0.3, 1.1);
  const run = bottom + FOOT_LAP - last.y;
  return Array.from({ length: 16 }, (_, step) => {
    const down = run * ((step + 1) / 16) ** 1.5;
    return { x: last.x - lean * 110 * (1 - Math.exp(-down / 110)), y: last.y + down, level: 1 };
  });
}

/** How far the window's sides and the section's top lie from the stage `canvas` is placed in. */
function usePageBleed(canvas: HTMLCanvasElement | null): Bleed | null {
  const [bleed, setBleed] = useState<Bleed | null>(null);
  useLayoutEffect(() => {
    const stage = canvas?.parentElement;
    const region = canvas?.closest("[data-region]");
    if (stage == null || region == null) return;
    const measure = () => {
      const box = stage.getBoundingClientRect();
      if (box.width === 0) return;
      const next = {
        left: box.left,
        right: document.documentElement.clientWidth - box.right,
        top: box.top - region.getBoundingClientRect().top,
      };
      setBleed((current) =>
        current != null &&
        Math.abs(current.left - next.left) < 0.5 &&
        Math.abs(current.right - next.right) < 0.5 &&
        Math.abs(current.top - next.top) < 0.5
          ? current
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(region);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [canvas]);
  return bleed;
}

function DrawnUprightEdge({
  stars,
  top,
  side,
}: {
  stars: readonly ScreenPoint[];
  top: number;
  side: number;
}) {
  const last = stars.at(-1);
  if (last == null) return null;
  return (
    <g className={styles.uprightEdge}>
      {/* The fade clips to the group's own box, which this widens to hold the rim's haze. */}
      <rect x={last.x - 40} y={top} width={40} height={last.y - top} fill="none" />
      <RankCurve stars={[{ x: side, y: top }, ...stars]} start={side} top={top} bottom={last.y} />
    </g>
  );
}

/** A card's edge carries marks between its stars, so its drawing follows the curve they stand on, from where that curve crosses the card's side. */
function DrawnCardEdge({
  stars,
  from,
  side,
}: {
  stars: readonly ScreenPoint[];
  from: number;
  side: number;
}) {
  if (stars.length === 0) return null;
  const rim = uprightRim(stars, { right: side, from });
  const inside = rim.findIndex(({ x }) => x < side);
  const [outer, inner] = [rim[inside - 1]!, rim[inside]!];
  const top = mix(outer.y, inner.y, (outer.x - side) / (outer.x - inner.x));
  return <DrawnUprightEdge stars={rim.slice(inside)} top={top} side={side} />;
}

/**
 * The edge across a plot in SVG: a crisp lit rim whose light rises into the open sky above it.
 * Every model the frontier outperforms sits inside the region below the rim, which keeps only a faint wash, so the light never clouds those models.
 */
function DrawnEdge({
  rim,
  bounds,
  contained,
}: {
  rim: readonly ScreenPoint[];
  bounds: PlotBounds;
  contained: boolean;
}) {
  const id = useId();
  const first = rim[0];
  const last = rim.at(-1);
  if (first == null || last == null) return null;
  const rimPath = rim
    .map(({ x, y }, index) => `${index ? "L" : "M"}${stableSvgNumber(x)},${stableSvgNumber(y)}`)
    .join("");
  const skyScale = Math.min(1, (bounds.bottom - bounds.top) / REFERENCE_PLOT_HEIGHT);
  const skyLayers = HORIZON_SKY.map(({ width, blur }) => ({
    width: stableSvgNumber(width * skyScale),
    blur: stableSvgNumber(blur * skyScale),
  }));
  const reach = Math.max(...HORIZON_SKY.map(({ width, blur }) => width / 2 + blur * 3));
  const landPath = `${rimPath}L${stableSvgNumber(last.x)},${stableSvgNumber(bounds.bottom)}L${stableSvgNumber(first.x)},${stableSvgNumber(bounds.bottom)}Z`;
  const light = `${id}-light`;
  const land = `${id}-land`;
  const skyMask = `${id}-sky-mask`;
  const skyLight = `${id}-sky-light`;
  const halo = `${id}-halo`;
  const sides = `${id}-sides`;
  const side = contained ? 0 : DRAWN_MARGIN;
  const region = {
    x: bounds.left - side,
    y: bounds.top - reach,
    width: Math.max(0, bounds.right - bounds.left + side * 2),
    height: Math.max(0, bounds.bottom - bounds.top + reach * 2),
  };
  return (
    <g clipPath={`url(#${sides})`}>
      <defs>
        <clipPath id={sides}>
          <rect {...region} />
        </clipPath>
        <linearGradient
          id={light}
          gradientUnits="userSpaceOnUse"
          x1={bounds.left}
          y1={0}
          x2={bounds.right}
          y2={0}
        >
          <HorizonLightStops />
        </linearGradient>
        <linearGradient
          id={land}
          gradientUnits="userSpaceOnUse"
          x1={0}
          y1={bounds.top}
          x2={0}
          y2={bounds.bottom}
        >
          <stop offset="0" stopColor="#6f8cff" stopOpacity="0.08" />
          <stop offset="1" stopColor="#6f8cff" stopOpacity="0" />
        </linearGradient>
        {skyLayers.map(({ blur }, index) => (
          <filter key={blur} id={`${skyLight}-${index}`} filterUnits="userSpaceOnUse" {...region}>
            <feGaussianBlur stdDeviation={blur} />
          </filter>
        ))}
        <filter id={halo} filterUnits="userSpaceOnUse" {...region}>
          <feGaussianBlur stdDeviation={HORIZON_HALO.blur} />
        </filter>
        {/* Only the reached region is kept dark, so the light stays in the sky. */}
        <mask id={skyMask} maskUnits="userSpaceOnUse" {...region}>
          <rect {...region} fill="#fff" />
          <path d={landPath} fill="#000" />
        </mask>
      </defs>
      <path d={landPath} fill={`url(#${land})`} />
      <g mask={`url(#${skyMask})`}>
        {skyLayers.map(({ width }, index) => (
          <path
            key={width}
            className={styles.horizonSky}
            d={rimPath}
            stroke={`url(#${light})`}
            strokeWidth={width}
            filter={`url(#${skyLight}-${index})`}
          />
        ))}
      </g>
      <path
        className={styles.horizonHalo}
        d={rimPath}
        stroke={`url(#${light})`}
        strokeWidth={HORIZON_HALO.width}
        filter={`url(#${halo})`}
      />
      <path className={styles.horizonEdge} d={rimPath} stroke={`url(#${light})`} />
      <path className={styles.horizonRim} d={rimPath} />
    </g>
  );
}

/** The horizon's cobalt-to-violet-to-rose light as SVG gradient stops, matching the --horizon-gradient token; literal so PNG exports, which drop stylesheet rules inside SVG, keep the same light. */
export function HorizonLightStops() {
  return (
    <>
      <stop offset="0" stopColor="#4a72ff" />
      <stop offset="0.58" stopColor="#8f6bff" />
      <stop offset="1" stopColor="#ff92bd" />
    </>
  );
}

/** The rim follows the measured stars exactly. Rank colours use the plot's vertical axis so even a tie that forms a vertical line has a gradient. */
export function RankCurve({
  stars,
  start,
  top,
  bottom,
}: {
  stars: readonly ScreenPoint[];
  start: number;
  top: number;
  bottom: number;
}) {
  const id = useId();
  const rim = stars.map(({ x, y }) => `${x},${y}`).join(" ");
  return (
    <g aria-hidden="true">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={bottom} y2={top}>
          <HorizonLightStops />
        </linearGradient>
        <linearGradient id={`${id}-sky`}>
          <stop stopColor="#253782" stopOpacity={0} />
          <stop offset="0.6" stopColor="#4352ad" stopOpacity={0.15} />
          <stop offset="1" stopColor="#845fa7" stopOpacity={0.2} />
        </linearGradient>
        <polyline id={`${id}-rim`} points={rim} />
      </defs>
      <polygon
        className={styles.rankSky}
        points={`${start},${top} ${stars[0]!.x},${top} ${rim} ${stars.at(-1)!.x},${bottom} ${start},${bottom}`}
        fill={`url(#${id}-sky)`}
      />
      <g stroke={`url(#${id})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <use href={`#${id}-rim`} className={styles.horizonMist} />
        <use href={`#${id}-rim`} className={styles.rankHalo} />
        <use href={`#${id}-rim`} className={styles.horizonEdge} />
        <use href={`#${id}-rim`} className={styles.horizonRim} />
      </g>
    </g>
  );
}
