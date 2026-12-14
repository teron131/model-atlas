"use client";

/** The two Timeline insets attach their readings to the plotted stars. A label occupies its own band, so selecting another model never moves the plot. */

import type { ReactNode } from "react";

import { providerLogo } from "../../shared/provider-theme";
import { type PlotBounds, plotBoundsFor } from "../plot/Primitives";
import { QUIET } from "../plot/RowChart";
import type { TimelinePoint } from "./chart-data";

import graphs from "../graphs.module.css";
import timeline from "./timeline.module.css";

export const ROW_STAR = {
  star: { role: "star", scale: 1.5, radius: 3.1 },
  crowded: { role: "star", scale: 1.1, radius: 2 },
  frontier: { role: "frontier", scale: 1.38, radius: 4.1 },
} as const;

export function timelineRows(width: number, count: number, chart: "labs" | "lookback") {
  const narrow = width < 560;
  const rowHeight = narrow ? 46 : 38;
  const labelWidth = narrow ? 136 : 260;
  const gap = 12;
  const margin = { top: 4, bottom: 30, left: 0, right: labelWidth };
  // The lowest two-line label can hang below its band when the rim is shallow.
  const height = margin.top + rowHeight * count + (narrow ? 16 : 6) + margin.bottom;
  const bounds = plotBoundsFor(width, height, margin);
  const range = [chart === "labs" ? 14 : 32, bounds.right - gap];
  const markY = (index: number) => bounds.top + (index + 0.5) * rowHeight;
  const labelBox = (star: Position, above?: Position): PlotBounds => {
    // Lower the label just enough to clear the incoming segment when the rim runs nearly horizontally.
    const rise =
      above && above.x > star.x ? (gap * (star.y - above.y)) / (above.x - star.x) : Infinity;
    const center = star.y + Math.max(narrow ? 8 : 0, (narrow ? 19 : 12) - rise);
    const half = narrow ? 17 : 12;
    const left = star.x + gap;
    return { left, right: left + labelWidth, top: center - half, bottom: center + half };
  };
  return { bounds, height, range, markY, labelBox };
}

type Position = { x: number; y: number };

export function TimelineRow({
  box,
  label,
  point,
  name = point.name,
  children,
  dimmed,
  pressed,
  onFocus,
  onBlur,
  onPick,
}: {
  box: PlotBounds;
  label: string;
  point: TimelinePoint;
  name?: string;
  children: ReactNode;
  dimmed: boolean;
  pressed: boolean;
  onFocus: () => void;
  onBlur: () => void;
  onPick: () => void;
}) {
  const { left, right, top, bottom } = box;
  const logo = providerLogo(point.provider);
  return (
    <g opacity={dimmed ? QUIET.text : 1}>
      <foreignObject x={left} y={top} width={right - left} height={bottom - top}>
        <div className={timeline.annotation} title={label}>
          <strong className={timeline.identity}>
            {logo && (
              <img className={graphs.readoutLogo} src={logo} width={14} height={14} alt="" />
            )}
            <span>{name}</span>
          </strong>
          <b>{point.score.toFixed(1)}</b>
          {children}
        </div>
      </foreignObject>
      <rect
        className={`${graphs.hit} ${timeline.focusRow}`}
        x={left}
        y={top}
        width={right - left}
        height={bottom - top}
        role="button"
        tabIndex={0}
        aria-pressed={pressed}
        aria-label={label}
        pointerEvents="none"
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          onPick();
        }}
      />
    </g>
  );
}
