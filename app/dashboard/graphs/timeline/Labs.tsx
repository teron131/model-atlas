"use client";

/** The field's frontier climbs across the window as the lit edge, one star per record, and each leading lab's best model stands in the dark beneath the latest record it reached, at its own release, so the path between the two is how long after the frontier the lab got there. Every star has a row of its own, which leaves its height without a scale. Pointing at a star previews its model and its lab's record history on the Timeline. */

import { scaleUtc } from "d3-scale";
import { memo, useId, useMemo, useState } from "react";

import { clamp } from "../../../../src/model-atlas/math-utils";
import { axisTextsOverlap, XAxisTicks } from "../../plot/Axes";
import {
  CHART_WIDTH,
  horizonAcross,
  monoWidth,
  type PlotBounds,
  type ScreenPoint,
} from "../../plot/geometry";
import { Horizon } from "../../plot/Horizon";
import { type AxisGuide, starGuide, XAxisGuides } from "../../plot/Interaction";
import { QUIET } from "../../plot/RowChart";
import { MUTED_STAR_GLOW } from "../../plot/sky-renderer";
import { SkyFigure } from "../../plot/SkyFigure";
import { StarMarks } from "../../plot/Stars";
import { useChartLayout } from "../../plot/use-chart-layout";
import { providerChartColor, providerDisplayName, providerLogo } from "../../shared/provider-theme";
import { DATE_FORMAT, DAY_MS, type TimelinePoint } from "./chart-data";
import { coverageFrontier, LAB_MINIMUM_MODELS, LEADING_LAB_COUNT, leadingLabs } from "./frontier";

import plotStyles from "../../plot/plot.module.css";
import graphs from "../graphs.module.css";
import timeline from "./timeline.module.css";

const LAB_STAR = { role: "frontier", scale: 1.9, radius: 4.1 } as const;
const RECORD_STAR = { role: "frontier", scale: 1.3, radius: 3.1 } as const;

const ROW_HEIGHT = 34;
// The first record's star keeps this far inside the plot's side, with room for the first month's label on its left.
const INSET = 32;
// A star's words start this far to its right.
const WORDS = { gap: 18, height: 22 };
// Words beside the lit edge sink until it has climbed this far above them, clear of its light.
const EDGE_CLEARANCE = 15;
// Below this width a lab's words are its name and how much later it was, a record's just its name, and the readout gives the rest.
const FULL_WORDS_WIDTH = 760;

type Row = {
  model: TimelinePoint;
  /** The newest record at the model's release whose score it matches or beats: the model itself where it set one. */
  reached: TimelinePoint;
  /** Whether this is a leading lab's best model. */
  lab: boolean;
};

/** `points` are the Timeline's population, its organization filter applied, and `end` its window's end in epoch ms; `focusLab` is the lab the chart draws, whose rows stay lit while the others quiet; `pickedId` is the Timeline's picked model, whose star stays pointed while it has a row. */
export const TimelineLabs = memo(function TimelineLabs({
  points,
  end,
  focusLab,
  pickedId,
  onPoint,
  onPick,
}: {
  points: TimelinePoint[];
  end: number;
  focusLab: string | null;
  pickedId: string | null;
  onPoint: (model: TimelinePoint | null) => void;
  /** A click or tap on a star or its words picks its model; one in empty sky gives `null`. */
  onPick: (model: TimelinePoint | null) => void;
}) {
  const layout = useChartLayout(CHART_WIDTH);
  const { width } = layout;
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const rows = useMemo(() => climb(points, end), [points, end]);
  const labCount = rows.filter(({ lab }) => lab).length;
  // One lab is its own frontier, with nobody to come after it.
  if (labCount < 2) return null;

  const full = width >= FULL_WORDS_WIDTH;
  const top = full ? 132 : 104;
  const foot = top + (rows.length - 1) * ROW_HEIGHT;
  const bounds: PlotBounds = { left: 0, right: width, top: 0, bottom: foot + 38 };
  const height = bounds.bottom + 34;
  const start = Math.min(...rows.map(({ reached }) => released(reached)));
  const wordsWidth = rows.map((row) => rowWordsWidth(row, full));
  // The climb takes all the width that still leaves every row's words room inside the plot.
  const right = Math.min(
    width - WORDS.gap,
    ...rows.map(
      ({ model }, index) =>
        INSET +
        ((width - INSET - WORDS.gap - wordsWidth[index]!) * (end - start)) /
          Math.max(1, released(model) - start),
    ),
  );
  const x = scaleUtc().domain([start, end]).range([INSET, right]);
  const places = new Map<TimelinePoint, ScreenPoint>(
    rows.map(({ model }, index) => [
      model,
      // The newest record rises by as much as its words sink, so its words keep the rows' spacing.
      { x: x(released(model)), y: top + index * ROW_HEIGHT - (index === 0 ? EDGE_CLEARANCE : 0) },
    ]),
  );
  const at = (model: TimelinePoint) => places.get(model)!;
  // Newest first, as the rows run.
  const records = rows.filter(isRecord).map(({ model }) => at(model));
  const rim = horizonAcross([...records].reverse(), bounds, "left");

  const pointedId = hovered ?? focused ?? pickedId;
  const pointed = rows.find(({ model }) => model.id === pointedId);
  const subjects =
    pointed != null
      ? [pointed]
      : focusLab == null
        ? null
        : rows.filter(({ model }) => model.provider === focusLab);
  // A lit row keeps the record it reached lit, and a lit record the labs that reached it.
  const quiet = ({ model, reached }: Row) =>
    subjects != null &&
    !subjects.some(
      (subject) =>
        subject.model === model || subject.model === reached || subject.reached === model,
    );
  const stars = rows.map((row) => ({
    key: row.model.id,
    ...at(row.model),
    color: providerChartColor(row.model.provider),
    ...(row.lab ? LAB_STAR : RECORD_STAR),
    glow: quiet(row) ? MUTED_STAR_GLOW : 1,
  }));
  const words = rows.map((row, index) => {
    const star = at(row.model);
    const left = star.x + WORDS.gap;
    const middle = star.y + (isRecord(row) ? sinkBeneathEdge(star, records) : 0);
    return {
      key: row.model.id,
      left,
      right: left + wordsWidth[index]!,
      top: middle - WORDS.height / 2,
      bottom: middle + WORDS.height / 2,
    };
  });
  const axis = monthAxis(start, end, full ? 12 : 4);
  const guides =
    pointed == null
      ? []
      : pathGuides(
          [...new Set([pointed.reached, pointed.model])].map((model) => {
            const star = at(model);
            return starGuide(star.x, star.y, DATE_FORMAT.format(released(model)));
          }),
          width,
        );
  const point = (model: TimelinePoint | null) => {
    setHovered(model?.id ?? null);
    onPoint(model);
  };
  const modelOf = (key: string | null) => rows.find(({ model }) => model.id === key)?.model ?? null;

  return (
    <div className={timeline.labs} data-capture-exclude>
      <div className={timeline.labsHead}>
        <h3>Labs</h3>
        <p aria-live="polite">
          {pointed == null ? (
            <>
              How long after the frontier each lab's best model caught up ·{" "}
              {labCount === LEADING_LAB_COUNT && `Top ${LEADING_LAB_COUNT} with `}
              {LAB_MINIMUM_MODELS}+ models
            </>
          ) : (
            <>
              <strong>{pointed.model.name}</strong> · {pointed.model.score.toFixed(1)} ·{" "}
              {isRecord(pointed)
                ? `Set the record on ${DATE_FORMAT.format(released(pointed.model))}`
                : afterWords(pointed)}
            </>
          )}
        </p>
      </div>
      <SkyFigure
        layout={layout}
        height={height}
        bounds={bounds}
        horizon={
          <Horizon
            across="window"
            inner
            rim={rim}
            leader={records[0]!}
            muted={subjects != null}
            width={width}
            bounds={bounds}
          />
        }
        stars={stars}
        pick={{
          stars,
          names: words,
          onPoint: (key) => point(modelOf(key)),
          onPick: (key) => {
            const model = modelOf(key);
            point(model);
            onPick(model);
          },
        }}
        flare={pointed?.model.id ?? null}
        label="Labs: how long after each frontier record the leading labs' best models reached it"
        role="group"
        onLeave={() => point(null)}
        underlay={rows.map((row) =>
          isRecord(row) ? null : (
            <CatchUpPath
              key={row.model.id}
              from={at(row.reached)}
              to={at(row.model)}
              highlight={pointed === row ? providerChartColor(row.model.provider) : undefined}
              dimmed={quiet(row)}
            />
          ),
        )}
      >
        <XAxisTicks
          ticks={axis.ticks}
          xPoint={x}
          y={bounds.bottom}
          format={axis.label}
          readings={guides.map(({ reading }) => reading)}
          labelMinGap={44}
          keyPrefix="labs"
        />
        {pointed == null ? null : (
          <XAxisGuides
            color={providerChartColor(pointed.model.provider)}
            bottom={bounds.bottom}
            guides={guides}
          />
        )}
        <StarMarks stars={stars} />
        {rows.map((row, index) => (
          <RowWords
            key={row.model.id}
            row={row}
            box={words[index]!}
            full={full}
            dimmed={quiet(row)}
            pressed={row.model.id === pickedId}
            onFocus={() => {
              setFocused(row.model.id);
              onPoint(row.model);
            }}
            onBlur={() => {
              setFocused(null);
              point(null);
            }}
            onPick={() => onPick(row.model)}
          />
        ))}
      </SkyFigure>
    </div>
  );
});

/** The path from a record down and across to a later model that reached it, brightest at its two ends. */
function CatchUpPath({
  from,
  to,
  highlight,
  dimmed,
}: {
  from: ScreenPoint;
  to: ScreenPoint;
  highlight?: string;
  dimmed: boolean;
}) {
  const id = useId();
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  // It leaves the record straight down, clear of its name, and arrives level with the later star.
  const steps = Math.ceil((dx + dy) / 6);
  const path = Array.from({ length: steps + 1 }, (_, step) => {
    const t = step / steps;
    return `${from.x + dx * t ** 2},${step === 0 ? from.y : to.y - (dy - 12) * (1 - t) ** 2}`;
  });
  // The fade reflects at the chord's midpoint, so both ends get the same light even on a nearly upright path.
  const span = Math.hypot(dx, dy);
  const reach = clamp(46 / (span / 2), 0.72, 1);
  const peak = highlight ? 1 : Math.min(0.84, 0.32 + span / 120);
  const color = highlight ?? "var(--ink)";
  return (
    <g className={plotStyles.dims} opacity={dimmed ? QUIET.mark : 1}>
      <linearGradient
        id={id}
        gradientUnits="userSpaceOnUse"
        spreadMethod="reflect"
        x1={from.x}
        y1={from.y}
        x2={from.x + dx / 2}
        y2={from.y + dy / 2}
      >
        <stop stopColor={color} stopOpacity={peak} />
        <stop offset={reach * 0.17} stopColor={color} stopOpacity={peak * 0.68} />
        <stop offset={reach * 0.52} stopColor={color} stopOpacity={highlight ? 0.55 : 0.26} />
        <stop offset={reach} stopColor={color} stopOpacity={highlight ? 0.4 : 0.15} />
      </linearGradient>
      <polyline
        points={path.join(" ")}
        stroke={`url(#${id})`}
        strokeWidth={1.1}
        strokeLinejoin="round"
        fill="none"
      />
    </g>
  );
}

function RowWords({
  row,
  box,
  full,
  dimmed,
  pressed,
  onFocus,
  onBlur,
  onPick,
}: {
  row: Row;
  box: PlotBounds;
  full: boolean;
  dimmed: boolean;
  pressed: boolean;
  onFocus: () => void;
  onBlur: () => void;
  onPick: () => void;
}) {
  const { model, lab } = row;
  const provider = providerDisplayName(model.provider);
  const logo = providerLogo(model.provider);
  const score = model.score.toFixed(1);
  const rect = { x: box.left, y: box.top, width: box.right - box.left, height: WORDS.height };
  return (
    <g>
      {/* The box is an estimate of the words, so a name set wider than it runs on rather than being cut. */}
      <foreignObject {...rect} overflow="visible">
        {/* Dimmed here and not on the group, whose opacity Safari does not carry to the logo. */}
        <div
          className={`${timeline.annotation} ${plotStyles.dims}`}
          data-record={!lab || undefined}
          style={{ opacity: dimmed ? QUIET.text : 1 }}
        >
          <strong className={timeline.identity}>
            {logo && (
              <img className={graphs.readoutLogo} src={logo} width={14} height={14} alt="" />
            )}
            <span>{lab ? provider : model.name}</span>
          </strong>
          {full && <b>{score}</b>}
          {full && lab && <span>{model.name}</span>}
          {lab && <span className={timeline.later}>{standing(row, full)}</span>}
        </div>
      </foreignObject>
      <rect
        className={`${plotStyles.hit} ${timeline.focusRow}`}
        {...rect}
        role="button"
        tabIndex={0}
        aria-pressed={pressed}
        aria-label={`${provider}, ${model.name}, Intelligence Index ${score}, ${isRecord(row) ? "set the record" : afterWords(row)}`}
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

/** About how wide a row's words set: the lab's mark, then the words `RowWords` writes with the gaps `.annotation` leaves between them. */
function rowWordsWidth(row: Row, full: boolean): number {
  const { model, lab } = row;
  const mono = (words: string) => 9 + monoWidth(words, "caption") * 1.1;
  const name = lab ? providerDisplayName(model.provider) : model.name;
  return (
    21 +
    name.length * 7.8 +
    (full ? mono(model.score.toFixed(1)) : 0) +
    (full && lab ? 9 + model.name.length * 6.8 : 0) +
    (lab ? mono(standing(row, full)) : 0)
  );
}

/** How far a record's words sink beneath its star for the edge climbing away over them to clear them; past the newest record the edge runs level. */
function sinkBeneathEdge(star: ScreenPoint, records: readonly ScreenPoint[]): number {
  const next = records[records.indexOf(star) - 1];
  const climbed = next == null ? 0 : (WORDS.gap * (star.y - next.y)) / Math.max(1, next.x - star.x);
  return Math.max(0, EDGE_CLEARANCE - climbed);
}

/** Keeps the two dates of a path from running into each other on the axis: where they would meet, the earlier reads to the left of its guide and the later to the right, inside the plot. */
function pathGuides(guides: AxisGuide[], width: number): AxisGuide[] {
  const [earlier, later] = guides;
  if (earlier == null || later == null || !axisTextsOverlap(earlier.reading, later.reading))
    return guides;
  const room = (guide: AxisGuide) => monoWidth(guide.reading.text, "caption");
  // The later date is fitted first, so the plot's side cannot push it back over the earlier one on phones.
  const from = Math.max(room(earlier) + 18, Math.min(later.x + 6, width - room(later) - 6));
  const to = Math.max(room(earlier) + 6, Math.min(earlier.x - 6, from - 12));
  return [
    { ...earlier, reading: { ...earlier.reading, x: to, anchor: "end" } },
    { ...later, reading: { ...later.reading, x: from, anchor: "start" } },
  ];
}

/** The records up to `end`, newest first, down to the oldest one a leading lab's best model has just reached, each followed by the leading labs that reached it later, soonest first. A lab short of the first record has no row. */
function climb(points: TimelinePoint[], end: number): Row[] {
  const records = coverageFrontier(points.filter((point) => released(point) <= end)).reverse();
  const labs = leadingLabs(points, end).flatMap(({ records: own }): Row[] => {
    const model = own.at(-1)!;
    const reached = records.find(
      (record) => released(record) <= released(model) && record.score <= model.score,
    );
    return reached == null ? [] : [{ model, reached, lab: true }];
  });
  const oldest = Math.max(...labs.map(({ reached }) => records.indexOf(reached)));
  return records
    .slice(0, oldest + 1)
    .flatMap((record) => [
      { model: record, reached: record, lab: labs.some(({ model }) => model === record) },
      ...labs
        .filter((row) => row.reached === record && !isRecord(row))
        .sort((a, b) => released(a.model) - released(b.model)),
    ]);
}

function isRecord({ model, reached }: Row): boolean {
  return model === reached;
}

/** What a leading lab's words say of its place: how much later than the frontier it was, or that it set the frontier. */
function standing(row: Row, full: boolean): string {
  if (isRecord(row)) return "frontier";
  return full ? `${lagWords(row)} later` : lagWords(row);
}

function afterWords(row: Row): string {
  return `${lagWords(row)} after ${row.reached.name}`;
}

function lagWords({ model, reached }: Row): string {
  const days = Math.round((released(model) - released(reached)) / DAY_MS);
  if (days < 45) return `${days} ${days === 1 ? "day" : "days"}`;
  return `${(days / 30.44).toFixed(1)} months`;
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
