/** What frames a plot: its ticks and title, the medians that cross it, and the corner where better results lie. A pointer's reading sits on an axis in place of the tick labels it would cover. */

import { type Margin, monoWidth, type PlotBounds } from "./geometry";

import styles from "./plot.module.css";

const AXIS_TICK_LENGTH = 7;

// Room a reading beside a vertical line's top end takes, so near the plot's right edge it turns to the line's left.
const TOP_READING_ROOM = 96;

// Readings are mono at the caption size or smaller, about this tall above the baseline.
const READING_ASCENT = 10;

/** Where a reading naming a vertical line sits, inside the plot's top: on the line's right, or on its left near the right edge. */
function topReading(x: number, bounds: PlotBounds) {
  const right = x <= bounds.right - TOP_READING_ROOM;
  return {
    x: right ? x + 8 : x - 8,
    y: bounds.top + 16,
    textAnchor: right ? "start" : "end",
  } as const;
}

/** Where a reading naming a horizontal line sits: above it, at the plot's right edge. */
function rightReading(y: number, bounds: PlotBounds) {
  return { x: bounds.right - 8, y: y - 7, textAnchor: "end" } as const;
}

/** The boxes the median names take inside the plot, for callouts to keep clear of. */
export function medianReadingBoxes(
  x: number,
  y: number,
  bounds: PlotBounds,
  labels: [string, string],
) {
  return [topReading(x, bounds), rightReading(y, bounds)].map((reading, index) => {
    const width = monoWidth(labels[index]!, "caption");
    const left = reading.textAnchor === "start" ? reading.x : reading.x - width;
    return { left, right: left + width, top: reading.y - READING_ASCENT, bottom: reading.y + 3 };
  });
}

/** Each median's name sits inside the plot beside its line's far end: the x median's at the top and the y median's above its line at the right. */
export function MedianCross({
  x,
  y,
  bounds,
  xLabel,
  yLabel,
}: {
  x: number;
  y: number;
  bounds: PlotBounds;
  xLabel: string;
  yLabel: string;
}) {
  return (
    <>
      <line className={styles.medianAxis} x1={x} x2={x} y1={bounds.top} y2={bounds.bottom} />
      <line className={styles.medianAxis} x1={bounds.left} x2={bounds.right} y1={y} y2={y} />
      <text className={styles.medianLabel} {...topReading(x, bounds)}>
        {xLabel}
      </text>
      <text className={styles.medianLabel} {...rightReading(y, bounds)}>
        {yLabel}
      </text>
    </>
  );
}

// A reading on the y-axis covers a tick label whose line is closer than this.
const AXIS_LINE_HEIGHT = 14;

/** A pointer's value read on the x-axis at `x`, anchored as SVG anchors its text. */
export type AxisReadingAt = { x: number; text: string; anchor: "start" | "middle" | "end" };

/** Whether two texts on the x-axis would overlap, with room for a reading's backdrop either side of each. */
export function axisTextsOverlap(text: AxisReadingAt, other: AxisReadingAt): boolean {
  const [left, right] = axisSpan(text);
  const [otherLeft, otherRight] = axisSpan(other);
  return left < otherRight && otherLeft < right;
}

function axisSpan({ x, text, anchor }: AxisReadingAt): [number, number] {
  const width = monoWidth(text, "caption");
  const left = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
  return [left - 6, left + width + 6];
}

export function XAxisTicks({
  ticks,
  xPoint,
  y,
  format,
  keyPrefix,
  labelMinGap = 0,
  tickGap = 0,
  readings = [],
}: {
  ticks: number[];
  xPoint: (value: number) => number;
  y: number;
  format: (value: number) => string;
  keyPrefix: string;
  labelMinGap?: number;
  /** Tick marks begin this far below the plot's edge, clearing a mark that straddles it; labels keep their place, where cursor readings also sit. */
  tickGap?: number;
  /** Pointer readings on the axis; a tick label one would overlap gives way to it rather than peeking out around its backdrop. */
  readings?: readonly AxisReadingAt[];
}) {
  let lastLabelX = Number.NEGATIVE_INFINITY;
  const labelVisibility = ticks.map((tick) => {
    const x = xPoint(tick);
    if (x - lastLabelX < labelMinGap) {
      return false;
    }
    lastLabelX = x;
    return true;
  });
  return ticks.map((tick, index) => (
    <g key={`${keyPrefix}-x-${tick}`}>
      <line
        className={styles.axisTick}
        x1={xPoint(tick)}
        x2={xPoint(tick)}
        y1={y + tickGap}
        y2={y + tickGap + AXIS_TICK_LENGTH}
      />
      {labelVisibility[index] &&
      !readings.some((reading) =>
        axisTextsOverlap(reading, { x: xPoint(tick), text: format(tick), anchor: "middle" }),
      ) ? (
        <text className={styles.axisLabel} x={xPoint(tick)} y={y + 24} textAnchor="middle">
          {format(tick)}
        </text>
      ) : null}
    </g>
  ));
}

export function YAxisTicks({
  ticks,
  yPoint,
  x,
  format,
  keyPrefix,
  tickGap = 0,
  reading,
}: {
  ticks: number[];
  yPoint: (value: number) => number;
  x: number;
  format: (value: number) => string;
  keyPrefix: string;
  /** Tick marks begin this far left of the plot's edge, clearing a mark that straddles it; labels keep their place, where cursor readings also sit. */
  tickGap?: number;
  /** The y of a pointer's reading on the axis; a tick label it would overlap gives way to it. */
  reading?: number;
}) {
  return ticks.map((tick) => (
    <g key={`${keyPrefix}-y-${tick}`}>
      <line
        className={styles.axisTick}
        x1={x - tickGap - AXIS_TICK_LENGTH}
        x2={x - tickGap}
        y1={yPoint(tick)}
        y2={yPoint(tick)}
      />
      {reading != null && Math.abs(yPoint(tick) - reading) < AXIS_LINE_HEIGHT ? null : (
        <text className={styles.axisLabel} x={x - 15} y={yPoint(tick) + 4} textAnchor="end">
          {format(tick)}
        </text>
      )}
    </g>
  ));
}

export function DirectionArrow({
  bounds,
  direction: directionName,
  showLabel,
}: {
  bounds: PlotBounds;
  direction: "upper-left" | "upper-right";
  showLabel: boolean;
}) {
  const right = directionName === "upper-right";
  const x = right ? bounds.right - 12 : bounds.left + 12;

  return (
    <g className={styles.cornerDirection} transform={`translate(${x} ${bounds.top + 12})`}>
      <title>Better</title>
      <path
        d="M0 9V0H9 M0 0L11 11"
        transform={right ? "scale(-1 1)" : undefined}
        stroke="currentColor"
        strokeWidth={1.6}
        fill="none"
      />
      {showLabel && (
        <text
          className={styles.cornerDirectionLabel}
          x={right ? -19 : 19}
          y={9}
          textAnchor={right ? "end" : "start"}
        >
          Better
        </text>
      )}
    </g>
  );
}

/** Only the y-axis is titled in the plot: the row of choices beneath each plot names its x-axis. */
export function YAxisTitle({
  height,
  margin,
  title,
  compact = false,
}: {
  height: number;
  margin: Margin;
  title: string;
  compact?: boolean;
}) {
  const plotMiddleY = margin.top + (height - margin.top - margin.bottom) / 2;
  // Above a compact plot the title starts over its scale's labels, in line with the panel's text.
  const x = compact ? 0 : 18;
  return (
    <text
      className={styles.axisTitle}
      data-over-plot={compact || undefined}
      x={x}
      y={compact ? 14 : plotMiddleY}
      textAnchor={compact ? "start" : "middle"}
      transform={compact ? undefined : `rotate(-90 ${x} ${plotMiddleY})`}
    >
      {title}
    </text>
  );
}
