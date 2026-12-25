/**
 * The leaderboard's planet edge, in the strip at the table's right: every row in view has its star where the sorted column's value falls on a scale cut to those rows, and the edge runs through the stars.
 * It repeats what the table says, so assistive technology skips it, and it follows the table's scroll between rows so the edge slides instead of jumping.
 */

import {
  type CSSProperties,
  memo,
  type MouseEvent,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";

import { clamp } from "../../../src/model-atlas/math-utils";
import { modelVariantKey } from "../../../src/model-atlas/stats/model-variants";
import { Horizon } from "../graphs/plot/Horizon";
import { EdgeBar } from "../graphs/plot/RowChart";
import { MUTED_EDGE_STAR_GLOW } from "../graphs/plot/sky-renderer";
import { type FigureStar, StarMarks } from "../graphs/plot/SkyFigure";
import { SkyPlot } from "../graphs/plot/SkyPlot";
import { openModelSheet } from "../model-sheet/open";
import { mix, REORDER_MS, useGlide } from "../shared/motion";
import { providerChartColor } from "../shared/provider-theme";
import { axisPlace, axisScale, type BarColumn, barColumn } from "./bar-panels";
import type { TableRow } from "./leaderboard-rows";
import type { SortState } from "./sort";

import graphs from "../graphs/graphs.module.css";

// Rows drawn beyond each end of the table's window, which a scroll carries into view before the page can redraw.
const ROWS_AHEAD = 6;
// Large enough to outshine the bars and the rim's own light, without crowding the curve.
const STAR_SCALE = 2;
// The table draws a row's small bars this far below the row's middle, and its bar here continues their line.
const BAR_DROP = 11.3;
// Bars start this far into the strip, clear of the table's fade.
const BAR_START = 10;
// The least a star stands into the strip, which leaves its bar long enough to see.
const INNER_LEAST = 28;
// The edge leaves the window's side this far above the first row, beside the section's heading.
const EDGE_ABOVE = 210;
// Scale figures keep this far apart, and this far from the outermost star, where one would sit on the edge.
const FIGURE_GAP = 46;
const FIGURE_CLEARANCE = 18;
// An edge with nothing to measure, as shares from its outermost place to its innermost.
const RESTING_SHARES = [0, 0.1, 0.32, 0.6];

type EdgeFrame = {
  width: number;
  height: number;
  /** Where the table's rows begin, and how tall their window is. */
  top: number;
  view: number;
  scrollTop: number;
};

export const LeaderboardEdge = memo(function LeaderboardEdge({
  rows,
  sort,
  rowHeight,
  tableScrollRef,
}: {
  /** In the order of `sort`, with the rows it has no value for last. */
  rows: readonly TableRow[];
  sort: SortState;
  rowHeight: number;
  tableScrollRef: RefObject<HTMLDivElement | null>;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const frame = useEdgeFrame(stageRef, tableScrollRef);
  const [hovered, setHovered] = useHoveredRow(tableScrollRef);
  // The rank is the Intelligence order, so it reads on that score's scale.
  const column = useMemo(
    () => barColumn(sort.key === "rank" ? "intelligence" : sort.key),
    [sort.key],
  );
  const places = useMemo(() => (column == null ? [] : columnPlaces(rows, column)), [rows, column]);
  const { width, height, top, view, scrollTop } = frame ?? EMPTY_FRAME;
  // Rows scrolled past, with their fraction.
  const scrolled = scrollTop / rowHeight;
  const inView = Math.round(view / rowHeight);
  const foot = top + view;
  // The rows in view and one beyond each end, so the edge runs on past the table's window.
  const first = Math.max(0, Math.floor(scrolled) - 1);
  const scale = visibleScale(places, scrolled, inView);
  // The edge slides from the old order to the new, and follows the scroll at once.
  const shares = useGlide({
    target: places.slice(first, Math.ceil(scrolled) + inView + 1).map(scale.share),
    change: `${sort.key}:${sort.direction}:${rows.length}`,
    ms: REORDER_MS,
    between: (from, to, share) => to.map((place, index) => mix(from?.[index], place, share)),
  });

  const outer = width - clamp(width * 0.23, 40, 80);
  const inner = clamp(width * 0.2, INNER_LEAST, 64);
  // The row about to come into view can lie far below the scale, and would take the edge in under the table.
  const x = (share: number) => Math.max(INNER_LEAST, outer - (outer - inner) * share);
  const y = (index: number) => top + (index + 0.5 - scrolled) * rowHeight + BAR_DROP;
  const measured = shares.length > 0;
  const edge = measured
    ? shares.map((share, index) => ({ x: x(share), y: y(first + index) }))
    : RESTING_SHARES.map((share, index) => ({
        x: x(share),
        y: top + (view * (index + 0.25)) / RESTING_SHARES.length,
      }));
  const ahead = ROWS_AHEAD * rowHeight;
  const lift = ahead - top;
  const start = Math.max(0, Math.floor(scrolled) - ROWS_AHEAD);
  const stars = places
    .slice(start, Math.ceil(scrolled) + inView + ROWS_AHEAD)
    .map((_, offset): FigureStar => {
      const index = start + offset;
      const { model } = rows[index]!;
      return {
        // A row still beyond the edge waits where it will arrive, at the end of the scale on its side.
        x: edge[index - first]?.x ?? (index < first ? outer : inner),
        y: y(index) + lift,
        key: modelVariantKey(model),
        color: providerChartColor(model.provider),
        role: index === 0 ? "leader" : "frontier",
        glow: hovered == null || hovered === index ? 1 : MUTED_EDGE_STAR_GLOW,
        scale: STAR_SCALE,
        radius: 4,
      };
    });
  const hoveredModel = hovered == null ? undefined : rows[hovered]?.model;
  const lit = hoveredModel == null ? null : modelVariantKey(hoveredModel);
  const rowAt = (event: MouseEvent<SVGRectElement>) => {
    const down = event.clientY - event.currentTarget.getBoundingClientRect().top;
    return clamp(Math.floor(down / rowHeight + scrolled), 0, rows.length - 1);
  };
  const plotHeight = view + ahead * 2;
  return (
    <div
      ref={stageRef}
      className="table-edge"
      style={
        {
          "--drawn-scroll": `${scrollTop}px`,
          "--rows-foot": `${foot}px`,
          "--rows-ahead": `${ahead}px`,
        } as CSSProperties
      }
      aria-hidden="true"
    >
      {frame == null ? null : (
        <>
          <div className="table-edge-sky">
            <div className={graphs.skyStage}>
              <Horizon
                stars={edge}
                from={top - EDGE_ABOVE}
                muted={!measured}
                width={width}
                reach={ahead}
              />
            </div>
          </div>
          <div className="table-edge-window" style={{ top: -lift, height: plotHeight }}>
            <SkyPlot
              scene={{
                width,
                height: plotHeight,
                bounds: { left: 0, right: width, top: 0, bottom: plotHeight },
                altitude: false,
                stars,
                view: null,
                flare: lit,
                found: [],
                compact: false,
              }}
              underlay={
                <>
                  {stars.map(({ key, x, y, color }) => (
                    <EdgeBar
                      key={key}
                      from={BAR_START}
                      to={x}
                      y={y}
                      color={color}
                      dimmed={lit != null && lit !== key}
                    />
                  ))}
                  <StarMarks stars={stars} />
                </>
              }
            />
          </div>
          <svg className="table-edge-scale" viewBox={`0 0 ${width} ${height}`}>
            {column == null || !measured
              ? null
              : scaleFigures(column, scale, outer - inner).map(({ label, share }) => (
                  <text
                    key={label}
                    className={graphs.axisLabel}
                    x={x(share)}
                    y={top - 14}
                    textAnchor="middle"
                  >
                    {label}
                  </text>
                ))}
            <rect
              className="table-edge-rows"
              x={0}
              y={top}
              width={width}
              height={view}
              onMouseMove={(event) => setHovered(rowAt(event))}
              onMouseLeave={() => setHovered(null)}
              onClick={(event) => {
                const row = rows[rowAt(event)];
                if (row != null) openModelSheet(row.model);
              }}
            />
          </svg>
        </>
      )}
    </div>
  );
});

const EMPTY_FRAME: EdgeFrame = { width: 0, height: 0, top: 0, view: 0, scrollTop: 0 };

/** Each measured row's place on the column's scale, up to the first row without a value; an amount of zero, which has no log, takes the lowest place. */
function columnPlaces(rows: readonly TableRow[], column: BarColumn): number[] {
  const places: number[] = [];
  for (const row of rows) {
    const reading = column.read(row);
    if (reading == null) break;
    places.push(axisPlace(reading.amount, column));
  }
  const lowest = Math.min(...places.filter(Number.isFinite));
  return Number.isFinite(lowest)
    ? places.map((place) => (Number.isFinite(place) ? place : lowest))
    : [];
}

type EdgeScale = ReturnType<typeof visibleScale>;

/** The scale the rows in view set: `share` runs from 0 at the first one's place, outermost, to 1 at the last one's, and both ends glide with the scroll between rows. */
function visibleScale(places: readonly number[], scrolled: number, inView: number) {
  const last = places.length - 1;
  const at = (position: number) => {
    if (last < 0) return 0;
    const held = clamp(position, 0, last);
    const before = places[Math.floor(held)]!;
    return before + (places[Math.ceil(held)]! - before) * (held - Math.floor(held));
  };
  const outermost = at(scrolled);
  const innermost = at(scrolled + inView - 1);
  const span = innermost - outermost;
  return {
    outermost,
    innermost,
    share: (place: number) => (span === 0 ? 0 : (place - outermost) / span),
  };
}

/** Round values on the scale in view, from the innermost out, dropping any that would crowd its neighbour or the outermost star; `length` is the scale's in pixels. */
function scaleFigures(column: BarColumn, scale: EdgeScale, length: number) {
  const figures: { label: string; share: number }[] = [];
  const { ticks } = axisScale([scale.outermost, scale.innermost], column, 7);
  for (const { place, label } of ticks) {
    const share = scale.share(place);
    if (share < FIGURE_CLEARANCE / length || share > 1) continue;
    figures.push({ share, label });
  }
  figures.sort((left, right) => right.share - left.share);
  const kept: typeof figures = [];
  for (const figure of figures) {
    const previous = kept.at(-1);
    if (previous == null || (previous.share - figure.share) * length >= FIGURE_GAP)
      kept.push(figure);
  }
  return kept;
}

/** The strip's size and the table's rows within it, measured again as either resizes or the rows scroll. A scroll is drawn before its own frame ends, since React would otherwise leave it to the next. */
function useEdgeFrame(
  stageRef: RefObject<HTMLDivElement | null>,
  tableScrollRef: RefObject<HTMLDivElement | null>,
): EdgeFrame | null {
  const [frame, setFrame] = useState<EdgeFrame | null>(null);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const table = tableScrollRef.current;
    if (stage == null || table == null) return;
    let pending = 0;
    const measure = () => {
      pending = 0;
      const next = {
        width: stage.clientWidth,
        height: stage.clientHeight,
        top: table.getBoundingClientRect().top - stage.getBoundingClientRect().top,
        view: table.clientHeight,
        scrollTop: Math.max(0, table.scrollTop),
      };
      setFrame((current) =>
        next.width === 0
          ? null
          : current != null &&
              (Object.keys(next) as (keyof EdgeFrame)[]).every((key) => current[key] === next[key])
            ? current
            : next,
      );
    };
    const schedule = () => {
      if (pending === 0) pending = requestAnimationFrame(measure);
    };
    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(stage);
    observer.observe(table);
    const follow = () => flushSync(measure);
    table.addEventListener("scroll", follow, { passive: true });
    return () => {
      cancelAnimationFrame(pending);
      observer.disconnect();
      table.removeEventListener("scroll", follow);
    };
  }, [stageRef, tableScrollRef]);
  return frame;
}

/** The row under the pointer, in the table or in the strip beside it. */
function useHoveredRow(tableScrollRef: RefObject<HTMLDivElement | null>) {
  const [hovered, setHovered] = useState<number | null>(null);
  useEffect(() => {
    const table = tableScrollRef.current;
    if (table == null) return;
    const point = (event: Event) => {
      const row = event.target instanceof Element ? event.target.closest("tbody tr") : null;
      setHovered(row instanceof HTMLTableRowElement ? row.sectionRowIndex : null);
    };
    const leave = () => setHovered(null);
    table.addEventListener("pointerover", point);
    table.addEventListener("pointerleave", leave);
    return () => {
      table.removeEventListener("pointerover", point);
      table.removeEventListener("pointerleave", leave);
    };
  }, [tableScrollRef]);
  return [hovered, setHovered] as const;
}
