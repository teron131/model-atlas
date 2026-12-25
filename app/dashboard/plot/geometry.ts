/** A plot's geometry in CSS pixels, free of React and styles: its margins and bounds, the room its text takes, where a frontier's edge runs past it, how large a model's star is, and the lines that join stars. */

import { clamp, meanOfFinite } from "../../../src/model-atlas/math-utils";
import type { ModelAtlasModel } from "../../../src/model-atlas/stats/types";

export type Margin = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type PlotBounds = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

export const SCATTER_CHART_MARGIN: Margin = {
  top: 14,
  right: 34,
  bottom: 34,
  left: 62,
};

/** The widest a section's plot draws; the horizon behind it goes on to the window's edges. */
export const CHART_WIDTH = 1640;

const SVG_NUMBER_DECIMALS = 3;

/** A compact plot sets its title above the plot and keeps a left gutter just wide enough for a three-digit y scale label at the phone micro size. */
export function scatterChartMargin(margin: Margin, compact: boolean): Margin {
  return compact ? { top: 28, right: 8, bottom: 30, left: 36 } : margin;
}

/** Rounds so server and client renders serialize identical SVG attributes. */
export function stableSvgNumber(value: number): number {
  return Number(value.toFixed(SVG_NUMBER_DECIMALS));
}

export function stableSvgScale(scale: (value: number) => number) {
  return (value: number) => stableSvgNumber(scale(value));
}

// The plots' mono type sizes in CSS pixels, as globals.css sets --type-micro-size and --type-caption-size, and the share of its size a mono character advances; with them a chart guesses where text will sit before it renders.
const MONO_SIZE = { micro: 10, caption: 11 };
const MONO_ADVANCE = 0.6;

/** About how wide `text` sets in the plots' mono type: `micro` for notes, `caption` for values, tick labels, and readings. */
export function monoWidth(text: string, size: keyof typeof MONO_SIZE): number {
  return text.length * MONO_SIZE[size] * MONO_ADVANCE;
}

export function plotBoundsFor(width: number, height: number, margin: Margin): PlotBounds {
  return {
    left: margin.left,
    right: width - margin.right,
    top: margin.top,
    bottom: height - margin.bottom,
  };
}

export type ScreenPoint = { x: number; y: number };

/** A point of a section's lit edge. `level` is its light from 0 to 1, where a lower level also softens the edge into dusk. */
export type RimPoint = ScreenPoint & { level: number };

export function polylineSegments(points: readonly ScreenPoint[]) {
  return points.slice(1).map((to, index) => ({
    x1: points[index]!.x,
    y1: points[index]!.y,
    x2: to.x,
    y2: to.y,
  }));
}

// An edge runs this far past the plot on each side, beyond the widest window's margins.
const RIM_REACH = 2400;

// Past its last model a frontier falls at the slope of its nearest steps, kept between these so it neither lies flat nor drops like a wall.
const FALL_SLOPE = { least: 0.3, most: 1 };

// The fall takes this long in CSS pixels to leave the plot and stops this far above its foot.
const FALL_RUN = 160;
const FALL_FLOOR = 6;

/**
 * Carry a frontier, given in ascending screen x, past both sides of its plot, so the edge crosses the whole window.
 * It runs level, since the best result reached there holds, except past the `falls` side, where no model lies beyond the outermost one and it falls away at the slope of the steps nearest to it.
 */
export function horizonAcross(
  points: readonly ScreenPoint[],
  bounds: PlotBounds,
  falls: "left" | "right" | null,
): RimPoint[] {
  const first = points[0];
  const last = points.at(-1);
  if (first == null || last == null) return [];
  const away = (side: "left" | "right"): ScreenPoint[] => {
    const from = side === "left" ? first : last;
    const out = side === "left" ? -1 : 1;
    const end = (side === "left" ? bounds.left : bounds.right) + out * RIM_REACH;
    if (falls !== side) return [{ x: end, y: from.y }];
    const inner =
      side === "left" ? points[Math.min(2, points.length - 1)]! : (points.at(-3) ?? first);
    const run = Math.abs(inner.x - from.x);
    const slope = clamp(run < 1 ? 0 : (from.y - inner.y) / run, FALL_SLOPE.least, FALL_SLOPE.most);
    const edge = side === "left" ? bounds.left : bounds.right;
    const reach = Math.max(FALL_RUN, (edge - from.x) * out + FALL_RUN);
    const y = Math.min(bounds.bottom - FALL_FLOOR, from.y + slope * reach);
    return [
      { x: from.x + out * reach, y },
      { x: end, y },
    ];
  };
  return [...away("left").reverse(), ...points, ...away("right")].map(({ x, y }) => ({
    x,
    y,
    level: 1,
  }));
}

type StarAnchor = {
  cx: number;
  cy: number;
  radius: number;
};

type StarConnectorSegment = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

/**
 * Size a star so its area tracks the mean of the model's available Intelligence, Agentic, Speed, and Value scores.
 * A model without any published score keeps the minimum radius.
 */
export function starMarkRadius(
  model: Pick<ModelAtlasModel, "scores">,
  minRadius: number,
  maxRadius: number,
): number {
  const mean = meanOfFinite([
    model.scores.intelligence_score,
    model.scores.agentic_score,
    model.scores.speed_score,
    model.scores.value_score,
  ]);
  const strength = Math.max(0, (mean ?? 0) / 100);
  return Math.sqrt(
    minRadius * minRadius + strength * (maxRadius * maxRadius - minRadius * minRadius),
  );
}

// The gap a line joining two stars leaves outside each one's edge.
const CONNECTOR_CLEARANCE = 2;

/** Join consecutive stars with segments that stop a small gap outside each edge; stars too close to clear both gaps get no segment. */
export function starConnectorSegments(anchors: readonly StarAnchor[]): StarConnectorSegment[] {
  return anchors.slice(1).flatMap((to, index) => {
    const from = anchors[index];
    if (from == null) {
      return [];
    }
    const deltaX = to.cx - from.cx;
    const deltaY = to.cy - from.cy;
    const distance = Math.hypot(deltaX, deltaY);
    const fromInset = from.radius + CONNECTOR_CLEARANCE;
    const toInset = to.radius + CONNECTOR_CLEARANCE;
    if (distance <= fromInset + toInset) {
      return [];
    }
    const unitX = deltaX / distance;
    const unitY = deltaY / distance;
    return [
      {
        x1: from.cx + unitX * fromInset,
        y1: from.cy + unitY * fromInset,
        x2: to.cx - unitX * toInset,
        y2: to.cy - unitY * toInset,
      },
    ];
  });
}
