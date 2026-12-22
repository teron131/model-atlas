/**
 * The leaderboard's planet edge, in the strip at the table's right: every row in view has its star where the sorted column's value falls on a scale cut to those rows, and the edge runs through the stars.
 * It repeats what the table says, so assistive technology skips it, and it follows the table's scroll between rows so the edge slides instead of jumping.
 */

import {
  memo,
  type MouseEvent,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { clamp, easeOut } from "../../../src/model-atlas/math-utils";
import { modelVariantKey } from "../../../src/model-atlas/stats/model-variants";
import { Horizon } from "../graphs/plot/Horizon";
import { modelTrails } from "../graphs/plot/Primitives";
import { MUTED_STAR_GLOW } from "../graphs/plot/sky-renderer";
import { type FigureStar, StarMarks } from "../graphs/plot/SkyFigure";
import { SkyPlot } from "../graphs/plot/SkyPlot";
import { openModelSheet } from "../model-sheet/open";
import { providerChartColor } from "../shared/provider-theme";
import { axisScale, type BarColumn, barColumn } from "./bar-panels";
import type { TableRow } from "./leaderboard-rows";
import type { SortState } from "./sort";

import graphs from "../graphs/graphs.module.css";

const VISIBLE_ROWS = 8;
// The edge leaves the window's side this far above the first row, beside the section's heading.
const EDGE_ABOVE = 210;
const SORT_SLIDE_MS = 700;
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
  /** Rows scrolled past, with their fraction. */
  scrolled: number;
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
  const frame = useEdgeFrame(stageRef, tableScrollRef, rowHeight);
  const [hovered, setHovered] = useHoveredRow(tableScrollRef);
  const trailId = useId();
  // The rank is the Intelligence order, so it reads on that score's scale.
  const column = useMemo(
    () => barColumn(sort.key === "rank" ? "intelligence" : sort.key),
    [sort.key],
  );
  const places = useMemo(() => (column == null ? [] : columnPlaces(rows, column)), [rows, column]);
  const { width, height, top, view, scrolled } = frame ?? EMPTY_FRAME;
  const foot = top + view;
  // The rows in view and one beyond each end, so the edge runs on past the table's window.
  const first = Math.max(0, Math.floor(scrolled) - 1);
  const scale = visibleScale(places, scrolled);
  const shares = useSortSlide(
    places.slice(first, Math.ceil(scrolled) + VISIBLE_ROWS + 1).map(scale.share),
    `${sort.key}:${sort.direction}:${rows.length}`,
  );

  const outer = width - clamp(width * 0.23, 40, 80);
  const inner = clamp(width * 0.2, 28, 64);
  const x = (share: number) => outer - (outer - inner) * share;
  const y = (index: number) => top + (index + 0.5 - scrolled) * rowHeight;
  const measured = shares.length > 0;
  const edge = measured
    ? shares.map((share, index) => ({ x: x(share), y: y(first + index) }))
    : RESTING_SHARES.map((share, index) => ({
        x: x(share),
        y: top + (view * (index + 0.25)) / RESTING_SHARES.length,
      }));
  const stars: FigureStar[] = [];
  if (measured)
    edge.forEach((point, index) => {
      const row = rows[first + index];
      if (row == null || point.y < top - 4 || point.y > foot + 4) return;
      stars.push({
        ...point,
        key: modelVariantKey(row.model),
        color: providerChartColor(row.model.provider),
        role: first + index === 0 ? "leader" : "frontier",
        glow: hovered == null || hovered === first + index ? 1 : 2 * MUTED_STAR_GLOW,
        scale: 1.6,
        radius: 4,
      });
    });
  const hoveredModel = hovered == null ? undefined : rows[hovered]?.model;
  const lit = hoveredModel == null ? null : modelVariantKey(hoveredModel);
  const trails = modelTrails(
    trailId,
    stars.map(({ color }) => color),
  );
  const rowAt = (event: MouseEvent<SVGRectElement>) => {
    const down = event.clientY - event.currentTarget.getBoundingClientRect().top;
    return clamp(Math.floor(down / rowHeight + scrolled), 0, rows.length - 1);
  };
  return (
    <div ref={stageRef} className="table-edge" aria-hidden="true">
      {frame == null ? null : (
        <SkyPlot
          scene={{
            width,
            height,
            bounds: { left: 0, right: width, top, bottom: foot },
            altitude: false,
            stars,
            flare: lit,
            found: [],
            compact: false,
          }}
          horizon={<Horizon stars={edge} from={top - EDGE_ABOVE} muted={!measured} width={width} />}
        >
          <svg viewBox={`0 0 ${width} ${height}`}>
            {trails.defs}
            {stars.map((star, index) => (
              <rect
                key={star.key}
                x={10}
                y={star.y - 0.5}
                width={Math.max(0, star.x - 24)}
                height={1}
                fill={trails.fills[index]}
                opacity={lit == null ? 0.7 : lit === star.key ? 1 : 0.25}
              />
            ))}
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
            <StarMarks stars={stars} />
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
        </SkyPlot>
      )}
    </div>
  );
});

const EMPTY_FRAME: EdgeFrame = { width: 0, height: 0, top: 0, view: 0, scrolled: 0 };

/** Each measured row's place on the column's scale, logged where the scale is, up to the first row without a value; an amount of zero, which has no log, takes the lowest place. */
function columnPlaces(rows: readonly TableRow[], column: BarColumn): number[] {
  const places: number[] = [];
  for (const row of rows) {
    const reading = column.read(row);
    if (reading == null) break;
    places.push(column.scale === "linear" ? reading.amount : Math.log10(reading.amount));
  }
  const lowest = Math.min(...places.filter(Number.isFinite));
  return Number.isFinite(lowest)
    ? places.map((place) => (Number.isFinite(place) ? place : lowest))
    : [];
}

type EdgeScale = ReturnType<typeof visibleScale>;

/** The scale the rows in view set: `share` runs from 0 at the first one's place, outermost, to 1 at the last one's, and both ends glide with the scroll between rows. */
function visibleScale(places: readonly number[], scrolled: number) {
  const last = places.length - 1;
  const at = (position: number) => {
    if (last < 0) return 0;
    const held = clamp(position, 0, last);
    const before = places[Math.floor(held)]!;
    return before + (places[Math.ceil(held)]! - before) * (held - Math.floor(held));
  };
  const outermost = at(scrolled);
  const innermost = at(scrolled + VISIBLE_ROWS - 1);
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

/** The strip's size and the table's rows within it, measured again as either resizes or the rows scroll. */
function useEdgeFrame(
  stageRef: RefObject<HTMLDivElement | null>,
  tableScrollRef: RefObject<HTMLDivElement | null>,
  rowHeight: number,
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
        scrolled: Math.max(0, table.scrollTop / rowHeight),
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
    table.addEventListener("scroll", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(pending);
      observer.disconnect();
      table.removeEventListener("scroll", schedule);
    };
  }, [stageRef, tableScrollRef, rowHeight]);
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

/** The edge's shares, which slide from the old order to the new when `order` changes, and follow the scroll at once otherwise. */
function useSortSlide(shares: readonly number[], order: string): readonly number[] {
  const [slide, setSlide] = useState<{ from: readonly number[]; eased: number } | null>(null);
  const shown =
    slide == null
      ? shares
      : shares.map((share, index) => {
          const from = slide.from[index] ?? share;
          return from + (share - from) * slide.eased;
        });
  const shownRef = useRef<readonly number[]>([]);
  const orderRef = useRef(order);
  useLayoutEffect(() => {
    if (orderRef.current === order) return;
    orderRef.current = order;
    const from = shownRef.current;
    if (from.length === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = clamp((now - start) / SORT_SLIDE_MS, 0, 1);
      setSlide(t === 1 ? null : { from, eased: easeOut(t) });
      if (t < 1) frame = requestAnimationFrame(step);
    };
    setSlide({ from, eased: 0 });
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      setSlide(null);
    };
  }, [order]);
  // Kept after each render, so the next order slides from what the reader last saw.
  useLayoutEffect(() => {
    shownRef.current = shown;
  });
  return shown;
}
