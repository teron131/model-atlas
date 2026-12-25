"use client";

/** Pointer picking, cursor overlays, and interactive hit targets for dashboard SVG plots. */

import {
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import type { ModelAtlasModel } from "../../../src/model-atlas/stats/types";
import { openModelSheet } from "../model-sheet/open";
import { modelName } from "../shared/model-display";
import { providerChartColor } from "../shared/provider-theme";
import type { AxisReadingAt } from "./Axes";
import type { PlotBounds, ScreenPoint } from "./geometry";
import { labelBoxes, type PlacedLabel } from "./label-placement";

import styles from "./plot.module.css";

// The pointer picks the nearest point within this many plot units, and none farther away.
const SNAP_DISTANCE = 24;

// A row chart's guide from the star at `x`, `y` down to the axis, and its reading there.
export type AxisGuide = { x: number; y: number; reading: AxisReadingAt };

/** The pointer's position in the SVG's viewBox units, for an event on the SVG or on a mark inside it. */
export function pointerPosition(event: ReactMouseEvent<SVGElement>): ScreenPoint {
  const target = event.currentTarget;
  const svg = target instanceof SVGSVGElement ? target : target.ownerSVGElement!;
  const bounds = svg.getBoundingClientRect();
  const viewBox = svg.viewBox.baseVal;
  return {
    x: ((event.clientX - bounds.left) / bounds.width) * viewBox.width,
    y: ((event.clientY - bounds.top) / bounds.height) * viewBox.height,
  };
}

/** The point nearest `at` within `SNAP_DISTANCE`, or none when `at` lies outside the plot or no point is that near. */
export function nearestPoint<Point extends ScreenPoint>(
  at: ScreenPoint,
  plot: PlotBounds,
  points: readonly Point[],
): Point | null {
  if (at.x < plot.left || at.x > plot.right || at.y < plot.top || at.y > plot.bottom) return null;
  let nearest: Point | null = null;
  let nearestDistance = Infinity;
  for (const point of points) {
    const distance = Math.hypot(point.x - at.x, point.y - at.y);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = point;
    }
  }
  return nearestDistance <= SNAP_DISTANCE ? nearest : null;
}

/** A mark the pointer can pick, at its star or across the box its name covers. */
export type PickStar = ScreenPoint & { key: string };
export type PickName = PlotBounds & { key: string };

// A placed name picks its star across its text and this much room around it.
const NAME_PICK_PADDING = 3;

/** The names an XY plot's pointer picks by in `pickAt`: every shown name that is placed and measured. */
export function pickNames(labels: readonly PlacedLabel[]): PickName[] {
  return labelBoxes(labels, NAME_PICK_PADDING);
}

function projectionColor(color: string): CSSProperties {
  return { "--projection-color": color } as CSSProperties;
}

/** A highlighted label's leader shares the lab colour of the axis guides. */
export function markHighlight(active: boolean, provider: string | null) {
  return active ? projectionColor(providerChartColor(provider)) : undefined;
}

/** What the pointer at `at` picks, as Pareto picks: a name under it picks its own star, so a name away from its star is read back to it; elsewhere the nearest star within reach, and in empty sky nothing. */
export function pickAt(
  at: ScreenPoint,
  plot: PlotBounds,
  stars: readonly PickStar[],
  names: readonly PickName[],
): string | null {
  const named = names.find(
    (box) => at.x >= box.left && at.x <= box.right && at.y >= box.top && at.y <= box.bottom,
  );
  return named?.key ?? nearestPoint(at, plot, stars)?.key ?? null;
}

/** A mouse previews as it moves and touch picks only on tap. Only clicks in empty sky bubble up to release a pin. */
export function pickHandlers<T>({
  hitAt,
  onPoint,
  onPick,
}: {
  hitAt: (at: ScreenPoint) => T | null;
  onPoint: (hit: T | null, at: ScreenPoint) => void;
  onPick: (hit: T | null) => void;
}) {
  return {
    onPointerMove: (event: ReactPointerEvent<SVGSVGElement>) => {
      if (event.pointerType === "touch") return;
      const at = pointerPosition(event);
      const hit = hitAt(at);
      event.currentTarget.style.cursor = hit == null ? "" : "pointer";
      onPoint(hit, at);
    },
    onClick: (event: ReactMouseEvent<SVGSVGElement>) => {
      const hit = hitAt(pointerPosition(event));
      if (hit != null) event.stopPropagation();
      onPick(hit);
    },
  };
}

export function CursorCapture({ bounds }: { bounds: PlotBounds }) {
  return (
    <rect
      className={styles.cursorCapture}
      x={bounds.left}
      y={bounds.top}
      width={Math.max(0, bounds.right - bounds.left)}
      height={Math.max(0, bounds.bottom - bounds.top)}
    />
  );
}

/** Guides run straight through the field to both axes. Readings replace the ticks they overlap. */
export function CursorProjectionLayer({
  projection,
  bounds,
  xLabel,
  yLabel,
  color,
}: {
  projection: ScreenPoint | null;
  bounds: PlotBounds;
  xLabel: string;
  yLabel: string;
  color?: string;
}) {
  if (!projection) {
    return null;
  }
  return (
    <g
      className={styles.cursorProjection}
      style={color == null ? undefined : projectionColor(color)}
    >
      <Guide from={projection} to={{ x: projection.x, y: bounds.bottom }} />
      <Guide from={projection} to={{ x: bounds.left, y: projection.y }} />
      <AxisReading x={projection.x} y={bounds.bottom + 24} textAnchor="middle">
        {xLabel}
      </AxisReading>
      <AxisReading x={bounds.left - 15} y={projection.y + 4} textAnchor="end">
        {yLabel}
      </AxisReading>
    </g>
  );
}

/** Row charts drop a guide from each picked star to its reading. Pass the same readings to `XAxisTicks` so overlapping tick labels give way. */
export function XAxisGuides({
  color,
  bottom,
  guides,
}: {
  color: string;
  bottom: number;
  guides: readonly AxisGuide[];
}) {
  return (
    <g className={styles.cursorProjection} style={projectionColor(color)}>
      {guides.map(({ x, y, reading }) => (
        <g key={reading.x}>
          <Guide from={{ x, y }} to={{ x, y: bottom }} />
          <AxisReading x={reading.x} y={bottom + 24} textAnchor={reading.anchor}>
            {reading.text}
          </AxisReading>
        </g>
      ))}
    </g>
  );
}

/** The one guide `XAxisGuides` drops from a pointed star at `x`, `y`, reading `text` on the axis under it. */
export function starGuide(x: number, y: number, text: string): AxisGuide {
  return { x, y, reading: { x, text, anchor: "middle" } };
}

// A guide's first dot sits this far from its star's centre, just off the body of a pointed star, because the guide is painted over the sky that draws the star.
const STAR_EDGE = 6;

function Guide({ from, to }: { from: ScreenPoint; to: ScreenPoint }) {
  const vertical = from.x === to.x;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const edge = length === 0 ? 0 : Math.min(1, STAR_EDGE / length);
  return (
    <g>
      <line
        className={styles.guideDots}
        x1={from.x + (to.x - from.x) * edge}
        y1={from.y + (to.y - from.y) * edge}
        x2={to.x}
        y2={to.y}
      />
      <path
        className={styles.guideTick}
        d={vertical ? `M${to.x - 5},${to.y}h10` : `M${to.x},${to.y - 5}v10`}
      />
    </g>
  );
}

// A reading's backdrop reaches this far past its text on either side.
const READING_PAD = 5;

/** A reading set where the axis labels sit, on a backdrop measured from its text so the tick label beneath gives way. */
function AxisReading({
  x,
  y,
  textAnchor,
  children,
}: {
  x: number;
  y: number;
  textAnchor: "start" | "middle" | "end";
  children: ReactNode;
}) {
  const text = useRef<SVGTextElement>(null);
  const [fit, setFit] = useState<{ box: DOMRect; shift: number } | null>(null);
  useLayoutEffect(() => {
    const node = text.current;
    if (node == null) return;
    const box = node.getBBox();
    const width = node.ownerSVGElement!.viewBox.baseVal.width;
    // A reading wider than the margin it reads in, such as a five-character score beside a phone's narrow y-axis, slides back inside the figure, backdrop and all, rather than be cut at its edge.
    const shift = Math.max(
      READING_PAD - box.x,
      Math.min(0, width - READING_PAD - (box.x + box.width)),
    );
    setFit({ box, shift });
  }, [x, y, textAnchor, children]);
  return (
    <g transform={fit == null || fit.shift === 0 ? undefined : `translate(${fit.shift} 0)`}>
      {fit == null ? null : (
        <rect
          className={styles.cursorReadingBackdrop}
          x={fit.box.x - READING_PAD}
          y={fit.box.y - 2}
          width={fit.box.width + 2 * READING_PAD}
          height={fit.box.height + 4}
          rx={2}
        />
      )}
      <text ref={text} className={styles.cursorProjectionLabel} x={x} y={y} textAnchor={textAnchor}>
        {children}
      </text>
    </g>
  );
}

export function PointHitTarget({
  cx,
  cy,
  model,
  onActiveChange,
}: {
  cx: number;
  cy: number;
  model: ModelAtlasModel;
  onActiveChange: (active: boolean) => void;
}) {
  const size = 28;
  return (
    <foreignObject
      data-capture-exclude
      x={cx - size / 2}
      y={cy - size / 2}
      width={size}
      height={size}
    >
      <button
        type="button"
        className={styles.pointButton}
        aria-label={`Show details for ${modelName(model)}`}
        aria-haspopup="dialog"
        // The keyboard previews a star by focusing it and opens the model's full sheet by choosing it; pointers pick stars through the plot, since the button takes no pointer events.
        onFocus={() => onActiveChange(true)}
        onClick={() => openModelSheet(model)}
        onBlur={() => onActiveChange(false)}
      />
    </foreignObject>
  );
}

/** A mark a click holds until a click lands anywhere but a mark tagged `data-keeps-pick` or a dialog, such as the model sheet; hovering another shows that one only while the pointer rests on it. */
export function usePick<T>(): [T | null, (pick: T | null) => void] {
  const [picked, setPicked] = useState<T | null>(null);
  useEffect(() => {
    if (picked == null) return;
    const release = (event: MouseEvent) => {
      if (
        !(
          event.target instanceof Element &&
          event.target.closest("[data-keeps-pick], [role=dialog]")
        )
      )
        setPicked(null);
    };
    document.addEventListener("click", release);
    return () => document.removeEventListener("click", release);
  }, [picked]);
  return [picked, setPicked];
}
