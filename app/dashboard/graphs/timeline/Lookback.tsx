"use client";

/** The Lookback links later releases to the latest record they reached. Each record anchors its group at its own date, including earlier records outside the ranked selection. */

import { scaleUtc } from "d3-scale";
import { memo, useId, useMemo, useState } from "react";

import { clamp } from "../../../../src/model-atlas/math-utils";
import { providerChartColor } from "../../shared/provider-theme";
import { topAndFound } from "../chart-data";
import { foundModelsPhrase, lastLocated } from "../ChartFind";
import { type PickStar, starGuide, usePick, XAxisGuides } from "../plot/Interaction";
import {
  axisTextsOverlap,
  CHART_WIDTH,
  monoWidth,
  RankCurve,
  XAxisTicks,
} from "../plot/Primitives";
import { QUIET } from "../plot/RowChart";
import { MUTED_STAR_GLOW } from "../plot/sky-renderer";
import { SkyFigure, StarMarks } from "../plot/SkyFigure";
import { useChartLayout } from "../use-chart-layout";
import { DATE_FORMAT, DAY_MS, type TimelinePoint } from "./chart-data";
import { coverageFrontier } from "./frontier";
import { ROW_STAR, TimelineRow, timelineRows } from "./Rows";

import timeline from "./timeline.module.css";

type Lookback = {
  point: TimelinePoint;
  /** The newest record released by the point's release whose score it matches or beats: the point itself when it set the frontier. */
  matched: TimelinePoint;
  days: number;
};

/** `points` are the Timeline's population, its organization filter applied; `located` and `matches` are its find field's located models and the models its query names, `null` without a query. */
export const TimelineLookback = memo(function TimelineLookback({
  points,
  located,
  matches,
}: {
  points: TimelinePoint[];
  located: ReadonlyMap<string, number>;
  matches: ReadonlySet<string> | null;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [picked, setPicked] = usePick<string>();
  const layout = useChartLayout(CHART_WIDTH);
  const { width, compact } = layout;
  const { strongest, found, rows } = useMemo(() => {
    // Search the Timeline's frontier newest first so each release gets the latest record it reached.
    const records = coverageFrontier(points).reverse();
    // A model below the first record has no comparison, even when a search finds it.
    const placeable = points.flatMap((point) => {
      const matched = records.find(
        (record) => record.releaseDate <= point.releaseDate && record.score <= point.score,
      );
      return matched == null ? [] : [{ point, matched }];
    });
    const { top: strongest, found } = topAndFound(
      placeable.sort((a, b) => b.point.score - a.point.score),
      ({ point }) => located.has(point.id),
    );
    const lookbacks: Lookback[] = [...strongest, ...found].map(({ point, matched }) => ({
      point,
      matched,
      days: Math.round((released(point) - released(matched)) / DAY_MS),
    }));
    const rows = [...new Set(lookbacks.map(({ matched }) => matched))]
      .sort((a, b) => released(b) - released(a))
      .flatMap((record) => [
        { point: record, matched: record, days: 0 },
        ...lookbacks
          .filter(({ point, matched }) => matched === record && point !== record)
          .sort((a, b) => a.days - b.days),
      ]);
    return { strongest, found, rows };
  }, [points, located]);
  if (rows.length === 0) return null;
  const foundPhrase = foundModelsPhrase(found.length);

  const grid = timelineRows(width, rows.length, "lookback");
  const { bounds, height, markY } = grid;
  const first = Math.min(...rows.map(({ matched }) => released(matched)));
  const last = Math.max(...rows.map(({ point }) => released(point)));
  const x = scaleUtc()
    .domain([new Date(first), new Date(last)])
    .range(grid.range);
  const at = (point: TimelinePoint) => x(new Date(point.releaseDate));
  const axis = monthAxis(first, last, compact ? 4 : 8);
  const pointedId = hovered ?? focused ?? picked;
  const pointed = rows.find(({ point }) => point.id === pointedId);
  // A record lights its whole group. A later release isolates just its path back to the record.
  const dimmed = (point: TimelinePoint, matched: TimelinePoint) => {
    if (pointed == null) return matches != null && !matches.has(point.id);
    if (pointed.point === pointed.matched) return matched !== pointed.point;
    return point !== pointed.point && point !== pointed.matched;
  };
  const positions = new Map(
    rows.map(({ point }, index) => [point, { x: at(point), y: markY(index) }] as const),
  );
  const records = rows
    .filter(({ point, matched }) => point === matched)
    .map(({ point }) => positions.get(point)!);
  const stars = rows.map(({ point, matched }) => ({
    key: point.id,
    ...positions.get(point)!,
    color: providerChartColor(point.provider),
    ...(matched === point ? ROW_STAR.frontier : ROW_STAR.star),
    glow: dimmed(point, matched) ? MUTED_STAR_GLOW : 1,
  }));
  const labels = rows.map(({ point, matched }) => {
    const star = positions.get(point)!;
    const above = point === matched ? records[records.indexOf(star) - 1] : undefined;
    return { key: point.id, ...grid.labelBox(star, above) };
  });
  const trails = rows.flatMap(({ point, matched }) => {
    if (point === matched) return [];
    const start = positions.get(matched)!;
    const end = positions.get(point)!;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    // The same samples draw and pick the whole arc. A vertical departure clears the record name and a horizontal arrival meets the new star.
    const steps = Math.ceil((Math.abs(dx) + dy) / 6);
    const path = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      return {
        key: point.id,
        x: start.x + dx * t ** 2,
        y: i === 0 ? start.y : end.y - (dy - 12) * (1 - t) ** 2,
      };
    });
    return [{ point, matched, path }];
  });
  const foundLast = lastLocated(located);
  const readout = pointed ?? rows.find(({ point }) => point.id === foundLast);
  const readingFormat = new Intl.DateTimeFormat("en", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year:
      new Date(first).getUTCFullYear() === new Date(last).getUTCFullYear() ? undefined : "numeric",
  });
  const ends =
    pointed == null
      ? []
      : pointed.days === 0
        ? [pointed.matched]
        : [pointed.matched, pointed.point];
  const guides = ends.map((end) => {
    const { x, y } = positions.get(end)!;
    return starGuide(x, y, readingFormat.format(new Date(end.releaseDate)));
  });
  const [earlier, later] = guides;
  if (earlier && later && axisTextsOverlap(earlier.reading, later.reading)) {
    // Fit the later date first so the axis can't push a year-bearing label back over the earlier one on phones.
    const rightStart = Math.max(
      monoWidth(earlier.reading.text, "caption") + 18,
      Math.min(later.x + 6, width - monoWidth(later.reading.text, "caption") - 6),
    );
    later.reading = { x: rightStart, text: later.reading.text, anchor: "start" };
    earlier.reading = {
      x: Math.max(
        monoWidth(earlier.reading.text, "caption") + 6,
        Math.min(earlier.x - 6, rightStart - 12),
      ),
      text: earlier.reading.text,
      anchor: "end",
    };
  }

  return (
    <div className={timeline.rowChart} data-capture-exclude>
      <div className={timeline.rowChartHead}>
        <h3>Lookback</h3>
        <p
          aria-label="Lookback details"
          aria-live="polite"
          data-pointed={readout != null || undefined}
        >
          {readout
            ? readout.matched === readout.point
              ? `${readout.point.name} · ${DATE_FORMAT.format(new Date(readout.point.releaseDate))}`
              : `${readout.matched.name} → ${readout.point.name}`
            : `Top ${strongest.length} models and the records they reached${foundPhrase == null ? "" : `, ${foundPhrase}`}`}
        </p>
      </div>
      <SkyFigure
        role="group"
        layout={layout}
        height={height}
        bounds={bounds}
        sky={false}
        textEdges="both"
        stars={stars}
        flare={pointedId}
        found={rows.flatMap(({ point }) => {
          const at = located.get(point.id);
          return at == null ? [] : [{ key: point.id, at }];
        })}
        label="Days each model shipped after the frontier record it surpasses"
        pick={{
          stars: [...stars, ...trails.flatMap(({ path }) => path.slice(1))],
          names: labels,
          onPoint: setHovered,
          onPick: setPicked,
        }}
        onLeave={() => setHovered(null)}
        underlay={
          <>
            {records.length > 1 && (
              <g opacity={pointed || matches ? QUIET.mark : 1}>
                <RankCurve
                  stars={records}
                  start={bounds.left}
                  top={bounds.top}
                  bottom={bounds.bottom}
                />
              </g>
            )}
            {trails.map(({ point, matched, path }) => (
              <ReleaseArc
                key={point.id}
                path={path}
                highlight={
                  pointed?.point === point ? providerChartColor(point.provider) : undefined
                }
                dimmed={dimmed(point, matched)}
              />
            ))}
          </>
        }
      >
        <XAxisTicks
          ticks={axis.ticks}
          xPoint={(value) => x(new Date(value))}
          y={bounds.bottom}
          format={axis.label}
          readings={guides.map(({ reading }) => reading)}
          keyPrefix="lookback"
          labelMinGap={45}
        />
        <StarMarks stars={stars} />
        {pointed && (
          <XAxisGuides
            color={providerChartColor(pointed.point.provider)}
            bottom={bounds.bottom}
            guides={guides}
          />
        )}
        {rows.map((row, index) => {
          const { point, matched, days } = row;
          return (
            <TimelineRow
              key={point.id}
              box={labels[index]!}
              point={point}
              label={comparison(row)}
              dimmed={dimmed(point, matched)}
              pressed={picked === point.id}
              onFocus={() => setFocused(point.id)}
              onBlur={() => setFocused(null)}
              onPick={() => setPicked(picked === point.id ? null : point.id)}
            >
              <span className={timeline.offset}>
                {point === matched ? "Frontier" : `+${dayCount(days)}`}
              </span>
            </TimelineRow>
          );
        })}
      </SkyFigure>
    </div>
  );
});

function ReleaseArc({
  path,
  highlight,
  dimmed,
}: {
  path: readonly PickStar[];
  highlight?: string;
  dimmed: boolean;
}) {
  const id = useId();
  const start = path[0]!;
  const end = path.at(-1)!;
  // Reflect the fade at the chord's midpoint so both dates get the same light, even on a vertical arc.
  const span = Math.hypot(end.x - start.x, end.y - start.y);
  const reach = clamp(46 / (span / 2), 0.72, 1);
  const peak = highlight ? 1 : Math.min(0.84, 0.32 + span / 120);
  const color = highlight ?? "var(--ink)";
  return (
    <g opacity={dimmed ? QUIET.mark : 1}>
      <linearGradient
        id={id}
        gradientUnits="userSpaceOnUse"
        spreadMethod="reflect"
        x1={start.x}
        y1={start.y}
        x2={(start.x + end.x) / 2}
        y2={(start.y + end.y) / 2}
      >
        <stop stopColor={color} stopOpacity={peak} />
        <stop offset={reach * 0.17} stopColor={color} stopOpacity={peak * 0.68} />
        <stop offset={reach * 0.52} stopColor={color} stopOpacity={highlight ? 0.55 : 0.22} />
        <stop offset={reach} stopColor={color} stopOpacity={highlight ? 0.4 : 0.11} />
      </linearGradient>
      <polyline
        points={path.map(({ x, y }) => `${x},${y}`).join(" ")}
        stroke={`url(#${id})`}
        strokeWidth={1.1}
        strokeLinejoin="round"
        fill="none"
      />
    </g>
  );
}

function released(point: TimelinePoint): number {
  return Date.parse(point.releaseDate);
}

/** Month starts from `from` to `to` (epoch ms), every `step` months counted from January, `step` being the finest of 1, 2, 3, or 6 months that keeps to `maxLines`, else a year; labels name the year only on the first tick and each January, so months fit a phone's axis: Sep 1 to Nov 17 2026 gives Sep 1, Oct 1, Nov 1, labelled "Sep 2026", "Oct", "Nov". */
function monthAxis(
  from: number,
  to: number,
  maxLines: number,
): { ticks: number[]; label: (tick: number) => string } {
  const start = new Date(from);
  const end = new Date(to);
  const months =
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  const step = [1, 2, 3, 6].find((candidate) => months / candidate <= maxLines) ?? 12;
  const ticks: number[] = [];
  // Date.UTC rolls month 12 over to the next January, so the loop counts months past the start's year.
  for (
    let month = start.getUTCMonth();
    Date.UTC(start.getUTCFullYear(), month, 1) <= to;
    month += 1
  ) {
    const tick = Date.UTC(start.getUTCFullYear(), month, 1);
    if (tick >= from && (month % 12) % step === 0) ticks.push(tick);
  }
  const label = (tick: number) =>
    new Date(tick).toLocaleDateString(
      "en",
      step === 12
        ? { timeZone: "UTC", year: "numeric" }
        : tick === ticks[0] || new Date(tick).getUTCMonth() === 0
          ? { timeZone: "UTC", month: "short", year: "numeric" }
          : { timeZone: "UTC", month: "short" },
    );
  return { ticks, label };
}

function comparison({ point, matched, days }: Lookback) {
  const date = DATE_FORMAT.format(new Date(point.releaseDate));
  return point === matched
    ? `${point.name} set the record at ${point.score.toFixed(1)} on ${date}`
    : `${point.name} reached ${point.score.toFixed(1)} on ${date}, ${dayCount(days)} after ${matched.name} set ${matched.score.toFixed(1)}`;
}

function dayCount(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}
