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

import type { ModelAtlasModel } from "../../../../src/model-atlas/stats/types";
import { openModelSheet } from "../../model-sheet/open";
import { modelName } from "../../shared/model-display";
import { labelBoxes, type PlacedLabel } from "./label-placement";
import type { AxisReadingAt, PlotBounds } from "./Primitives";
import { lineBehind, type LineStar } from "./star-marks";

import styles from "../graphs.module.css";

// The pointer picks the nearest point within this many plot units, and none farther away.
const SNAP_DISTANCE = 24;

type CursorProjection = {
  x: number;
  y: number;
  xValue: number;
  yValue: number;
};

type PlotPoint = { x: number; y: number };

// A row chart's guide from the star at `x`, `y` down to the axis, and its reading there.
type AxisGuide = { x: number; y: number; reading: AxisReadingAt };

/** The pointer's position in the SVG's viewBox units, for an event on the SVG or on a mark inside it. */
export function pointerPosition(event: ReactMouseEvent<SVGElement>): PlotPoint {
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
export function nearestPoint<Point extends PlotPoint>(
  at: PlotPoint,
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
export type PickStar = PlotPoint & { key: string };
export type PickName = PlotBounds & { key: string };

// A placed name picks its star across its text and this much room around it.
const NAME_PICK_PADDING = 3;

/** The names an XY plot's pointer picks by in `pickAt`: every shown name that is placed and measured. */
export function pickNames(labels: readonly PlacedLabel[]): PickName[] {
  return labelBoxes(labels, NAME_PICK_PADDING);
}

/** The style giving the guides, readings, and lit names inside it the pointed model's lab colour. */
export function projectionColor(color: string): CSSProperties {
  return { "--projection-color": color } as CSSProperties;
}

/** What the pointer at `at` picks, as Pareto picks: a name under it picks its own star, so a name away from its star is read back to it; elsewhere the nearest star within reach, and in empty sky nothing. */
export function pickAt(
  at: PlotPoint,
  plot: PlotBounds,
  stars: readonly PickStar[],
  names: readonly PickName[],
): string | null {
  const named = names.find(
    (box) => at.x >= box.left && at.x <= box.right && at.y >= box.top && at.y <= box.bottom,
  );
  return named?.key ?? nearestPoint(at, plot, stars)?.key ?? null;
}

/** An SVG's handlers for pointing and picking by `pickAt`: a mouse points as it moves, a touch only by tapping; a click or tap on a mark picks it and goes no further, while one in empty sky picks nothing, letting any pick go as Pareto's does, and passes on to the page. */
export function pickHandlers({
  plot,
  stars,
  names,
  onPoint,
  onPick,
}: {
  plot: PlotBounds;
  stars: readonly PickStar[];
  names: readonly PickName[];
  onPoint: (key: string | null) => void;
  onPick: (key: string | null) => void;
}) {
  const keyAt = (event: ReactMouseEvent<SVGSVGElement>) =>
    pickAt(pointerPosition(event), plot, stars, names);
  return {
    onPointerMove: (event: ReactPointerEvent<SVGSVGElement>) => {
      if (event.pointerType === "touch") return;
      const key = keyAt(event);
      event.currentTarget.style.cursor = key == null ? "" : "pointer";
      onPoint(key);
    },
    onClick: (event: ReactMouseEvent<SVGSVGElement>) => {
      const key = keyAt(event);
      if (key != null) event.stopPropagation();
      onPick(key);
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

/** Pareto's pointer for an XY plot: dashed guides from the pointed star to both axes, behind every star in `stars` and the lit names' text in `boxes` but on through dimmed names, and readings on the axes over the tick labels, outside the plot where model names never go. */
export function CursorProjectionLayer({
  projection,
  bounds,
  stars,
  boxes,
  xLabel,
  yLabel,
  color,
}: {
  projection: CursorProjection | null;
  bounds: PlotBounds;
  stars: readonly LineStar[];
  boxes: readonly PlotBounds[];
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
      <Guide
        from={projection}
        to={{ x: projection.x, y: bounds.bottom }}
        stars={stars}
        boxes={boxes}
      />
      <Guide
        from={projection}
        to={{ x: bounds.left, y: projection.y }}
        stars={stars}
        boxes={boxes}
      />
      <AxisReading x={projection.x} y={bounds.bottom + 24} textAnchor="middle">
        {xLabel}
      </AxisReading>
      <AxisReading x={bounds.left - 15} y={projection.y + 4} textAnchor="end">
        {yLabel}
      </AxisReading>
    </g>
  );
}

/** Pareto's pointer for a row chart: dashed guides in `color` from stars straight down to the x-axis at `bottom`, behind every star in `stars` and text in `boxes`, each reading its value there over the tick labels, which `XAxisTicks` clears when given the same readings. */
export function XAxisGuides({
  color,
  bottom,
  stars,
  boxes,
  guides,
}: {
  color: string;
  bottom: number;
  stars: readonly LineStar[];
  boxes: readonly PlotBounds[];
  guides: readonly AxisGuide[];
}) {
  return (
    <g className={styles.cursorProjection} style={projectionColor(color)}>
      {guides.map(({ x, y, reading }) => (
        <g key={reading.x}>
          <Guide from={{ x, y }} to={{ x, y: bottom }} stars={stars} boxes={boxes} />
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

/** A dashed guide straight from the pointed star at `from` to `to`, meeting the pointed star's flaring body and running behind every other star in `stars` and text in `boxes`. */
function Guide({
  from,
  to,
  stars,
  boxes,
}: {
  from: PlotPoint;
  to: PlotPoint;
  stars: readonly LineStar[];
  boxes: readonly PlotBounds[];
}) {
  return lineBehind(from, to, stars, boxes, from).map((piece) => (
    <line key={`${piece.x1},${piece.y1}`} {...piece} />
  ));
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

/** A mark a click holds until a click lands anywhere but a mark tagged `data-keeps-pick`; hovering another shows that one only while the pointer rests on it. */
export function usePick<T>(): [T | null, (pick: T | null) => void] {
  const [picked, setPicked] = useState<T | null>(null);
  useEffect(() => {
    if (picked == null) return;
    const release = (event: MouseEvent) => {
      if (!(event.target instanceof Element && event.target.closest("[data-keeps-pick]")))
        setPicked(null);
    };
    document.addEventListener("click", release);
    return () => document.removeEventListener("click", release);
  }, [picked]);
  return [picked, setPicked];
}
