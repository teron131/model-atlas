"use client";

/** The effort plot and its controls share one preview, so the curve and the cost of each step can be read together without covering other efforts. */

import { type CSSProperties, type MouseEvent, useId, useState } from "react";

import { formatResourceRatio } from "../../shared/resource-ratio-display";
import { GraphToggle } from "../graphs/GraphToggle";
import { linearAxisScale } from "../graphs/plot/axis-scale";
import { calloutLabelPlacements } from "../graphs/plot/label-placement";
import { TextPointLabel, useLabelSizes } from "../graphs/plot/Primitives";
import type { SkyPlotScene } from "../graphs/plot/sky-renderer";
import { SkyPlot } from "../graphs/plot/SkyPlot";
import { starConnectorSegments } from "../graphs/plot/star-marks";
import { providerChartColor } from "../shared/provider-theme";
import { formatScore } from "../table/format";
import { type EffortPoint, entryEffort, familyName, type SheetEntry } from "./entries";
import { type ModelSheetSlot, selectModelSheetEffort } from "./open";
import { SheetSection } from "./Sections";
import {
  LABEL_MARGIN,
  LIT_STAR_RADIUS,
  SheetPlotFrame,
  SheetStar,
  useSheetPlot,
} from "./SheetPlot";

import graphStyles from "../graphs/graphs.module.css";
import styles from "./model-sheet.module.css";

const BEST = "best";
const BEST_TITLE =
  "The leaderboard's best-effort row: the strongest variant, with other efforts' direct results filling its gaps";
const CURVE_HEIGHT = 168;
// Efforts other than the lit one sit a little smaller than its star.
const STAR_RADIUS = 2.4;
// A star answers the pointer this far from its centre, so small, close efforts stay easy to find.
const STAR_REACH = 11;

type EffortPreview = { slot: ModelSheetSlot; effort: string | null };
type EffortCurve = { entry: SheetEntry; effort: string | null; points: readonly EffortPoint[] };

/** Costs on the curve use only benchmarks shared by the family's efforts, so they can differ from Cost× in Resources. */
export function ReasoningEffort({ entries }: { entries: readonly SheetEntry[] }) {
  const [preview, setPreview] = useState<EffortPreview | null>(null);
  const comparing = entries.length > 1;
  const models = entries.map((entry) => ({
    entry,
    points: entry.efforts.points,
    effort:
      preview?.slot === entry.slot && preview.effort != null ? preview.effort : entryEffort(entry),
  }));
  const curves = models.filter(({ points }) => points.length > 1);
  const show = (next: EffortPreview | null) => {
    setPreview((current) =>
      current?.slot === next?.slot && current?.effort === next?.effort ? current : next,
    );
  };
  return (
    <SheetSection
      id="model-sheet-efforts"
      title="Reasoning effort"
      detail={!comparing && curves.length > 0 ? costBasis(entries[0]!) : null}
    >
      {curves.length > 0 ? <EffortPlot curves={curves} preview={preview} onPreview={show} /> : null}
      <div className={styles.effortChoices}>
        {models.map((model) => (
          <EffortChoices key={model.entry.slot} model={model} named={comparing} onPreview={show} />
        ))}
      </div>
    </SheetSection>
  );
}

function costBasis(entry: SheetEntry) {
  const count = entry.efforts.benchmarkCount;
  return `Cost on ${count} shared ${count === 1 ? "benchmark" : "benchmarks"}`;
}

function EffortPlot({
  curves,
  preview,
  onPreview,
}: {
  curves: EffortCurve[];
  preview: EffortPreview | null;
  onPreview: (preview: EffortPreview | null) => void;
}) {
  const skyId = useId();
  const points = curves.flatMap((curve) => curve.points);
  const scoreAxis = linearAxisScale(
    points.map((point) => point.intelligence),
    { paddingRatio: 0.2, targetTickCount: 3, formatTick: (value) => value.toFixed(0) },
  );
  const plot = useSheetPlot(
    CURVE_HEIGHT,
    points.map((point) => point.cost),
    scoreAxis.domain,
  );
  // Two views of one family share a single path. A point on it selects the opened model unless the pinned controls are being explored.
  const shared =
    curves.length === 2 && familyName(curves[0]!.entry) === familyName(curves[1]!.entry);
  const active = curves.find(({ entry }) => entry.slot === preview?.slot);
  const visible = shared ? [active ?? curves.at(-1)!] : curves;
  const series = visible.map(({ entry, effort, points: curve }) => {
    const muted = active != null && entry.slot !== active.entry.slot;
    const color = providerChartColor(entry.row.model.provider);
    const anchors = curve.map((point) => ({
      key: `${entry.slot}-${point.effort}`,
      entry,
      point,
      muted,
      lit:
        !muted &&
        (shared && !active
          ? curves.some((model) => model.effort === point.effort)
          : point.effort === effort),
      cx: plot.x(point.cost),
      cy: plot.y(point.intelligence),
      // Labels keep their places while a preview enlarges a star.
      radius: LIT_STAR_RADIUS,
      color,
    }));
    const path = anchors
      .map(({ cx, cy }, index) => `${index === 0 ? "M" : "L"}${cx},${cy}`)
      .join("");
    return { entry, muted, color, anchors, path };
  });
  const marks = series.flatMap(({ anchors }) => anchors);
  type Mark = (typeof marks)[number];
  const focused = marks.find((mark) => mark.lit && mark.entry.slot === preview?.slot);
  const labels =
    series.length > 1 && active == null
      ? series.map(({ entry, anchors }) => ({ ...anchors.at(-1)!, label: familyName(entry) }))
      : marks.filter((mark) => !mark.muted).map((mark) => ({ ...mark, label: mark.point.effort }));
  const { svgRef, labelSizes } = useLabelSizes(
    labels.map((label) => label.label).join("\0"),
    plot.compact,
  );
  const placements = calloutLabelPlacements({
    labels: labels.map(({ key, label, cx, cy, radius }) => ({
      key,
      label,
      cx,
      cy,
      radius,
      size: labelSizes[label],
    })),
    // A stepped-back series may sit under the lit series' names, as muted Pareto points do.
    obstacles: marks.map(({ key, cx, cy, radius, muted }) => ({
      key,
      cx,
      cy,
      radius,
      weight: muted ? 0.15 : 1,
    })),
    bounds: plot.bounds,
    reservedBoxes: plot.reservedBoxes,
    segments: series.flatMap(({ muted, anchors }) => (muted ? [] : starConnectorSegments(anchors))),
  });
  const description = [
    "Intelligence against Cost× by reasoning effort.",
    ...curves.map(
      ({ entry, points: curve }) =>
        `${familyName(entry)}: ${curve
          .map(
            (point) =>
              `${point.effort} ${formatScore(point.intelligence)} at ${formatResourceRatio(point.cost)}`,
          )
          .join(", ")}.`,
    ),
  ].join(" ");
  const scene: SkyPlotScene = {
    width: plot.width,
    height: plot.height,
    bounds: plot.bounds,
    sky: false,
    rim: [],
    trail: null,
    muted: false,
    stars: marks
      .filter((mark) => mark.lit)
      .map(({ key, cx, cy, color }) => ({
        key,
        x: cx,
        y: cy,
        color,
        role: "frontier",
        scale: 1.12,
        glow: 1,
      })),
    flare: focused?.key ?? null,
    found: [],
    compact: plot.compact,
  };
  const pointAt = (mark: Mark) => onPreview({ slot: mark.entry.slot, effort: mark.point.effort });
  const leave = () => onPreview(null);
  // Along a curve, the pointer answers for the curve's nearest effort, as a Timeline lab line answers for its nearest release.
  const nearestMark = (event: MouseEvent<SVGPathElement>, anchors: Mark[]) => {
    const rect = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const px = ((event.clientX - rect.left) * plot.width) / rect.width;
    const py = ((event.clientY - rect.top) * plot.height) / rect.height;
    const distance = (mark: Mark) => Math.hypot(mark.cx - px, mark.cy - py);
    return anchors.reduce((best, mark) => (distance(mark) < distance(best) ? mark : best));
  };

  return (
    <div {...plot.plotHost} className={`${graphStyles.chartTokens} ${styles.plot}`}>
      <SkyPlot
        scene={scene}
        underlay={
          <>
            <defs>
              <linearGradient id={skyId} x1="0" x2="1" y1="1" y2="0">
                <stop stopColor="#243057" stopOpacity={0} />
                <stop offset="0.68" stopColor="#4553b0" stopOpacity={0.22} />
                <stop offset="1" stopColor="#925ea6" stopOpacity={0.28} />
              </linearGradient>
            </defs>
            <rect
              className={graphStyles.rankSky}
              x={plot.bounds.left}
              y={plot.bounds.top}
              width={plot.bounds.right - plot.bounds.left}
              height={plot.bounds.bottom - plot.bounds.top}
              fill={`url(#${skyId})`}
            />
            <SheetPlotFrame plot={plot} scoreTicks={scoreAxis.ticks} />
            {series.map(({ entry, muted, color, path }) => (
              <path
                key={entry.slot}
                className={styles.effortLine}
                data-muted={muted || undefined}
                d={path}
                stroke={color}
              />
            ))}
          </>
        }
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${plot.width} ${plot.height}`}
          role="img"
          aria-label={description}
        >
          {marks.map((mark) => (
            <SheetStar
              key={mark.key}
              cx={mark.cx}
              cy={mark.cy}
              radius={mark.lit ? LIT_STAR_RADIUS : STAR_RADIUS}
              color={mark.color}
              lit={mark.lit}
              muted={mark.muted}
            />
          ))}
          {focused ? (
            <path
              className={graphStyles.guideDots}
              color={focused.color}
              fill="none"
              pointerEvents="none"
              d={`M${plot.bounds.left},${focused.cy}H${focused.cx}V${plot.bounds.bottom}`}
            />
          ) : null}
          {labels.map((label) => (
            <TextPointLabel
              key={label.key}
              label={label.label}
              cx={label.cx}
              cy={label.cy}
              width={plot.width}
              height={plot.height}
              margin={LABEL_MARGIN}
              placement={placements.get(label.key)}
            />
          ))}
          {series.map(({ entry, anchors, path }) => (
            <path
              key={entry.slot}
              className={styles.effortLineReach}
              d={path}
              onPointerEnter={(event) => pointAt(nearestMark(event, anchors))}
              onPointerMove={(event) => pointAt(nearestMark(event, anchors))}
              onPointerLeave={leave}
              onClick={(event) =>
                selectModelSheetEffort(entry.slot, nearestMark(event, anchors).point.effort)
              }
            />
          ))}
          {marks.map((mark) => (
            <circle
              key={`${mark.key}-reach`}
              className={styles.effortReach}
              cx={mark.cx}
              cy={mark.cy}
              r={STAR_REACH}
              onPointerEnter={() => pointAt(mark)}
              onPointerLeave={leave}
              onClick={() => selectModelSheetEffort(mark.entry.slot, mark.point.effort)}
            />
          ))}
        </svg>
      </SkyPlot>
    </div>
  );
}

function EffortChoices({
  model: { entry, effort, points },
  named,
  onPreview,
}: {
  model: EffortCurve;
  named: boolean;
  onPreview: (preview: EffortPreview | null) => void;
}) {
  const name = familyName(entry);
  const index = points.findIndex((point) => point.effort === effort);
  const point = points[index];
  const score =
    point?.intelligence ??
    entry.variants.find(({ model }) => model.reasoning_effort === effort)?.model.scores
      .intelligence_score;
  return (
    <div
      className={styles.effortChoiceRow}
      style={{ "--star": providerChartColor(entry.row.model.provider) } as CSSProperties}
      onPointerEnter={() => onPreview({ slot: entry.slot, effort: null })}
      onPointerLeave={() => onPreview(null)}
    >
      {named ? (
        <div className={styles.effortModel}>
          <strong>{name}</strong>
          {points.length > 1 ? <span>{costBasis(entry)}</span> : null}
        </div>
      ) : null}
      {entry.variants.length > 1 ? (
        <div aria-live="polite" aria-atomic="true">
          <div className={styles.effortMetrics}>
            <strong>{effort}</strong>
            <span>
              Intelligence <b>{formatScore(score)}</b>
            </span>
            {points.length > 1 ? (
              <span>
                Cost <b>{point ? formatResourceRatio(point.cost) : "—"}</b>
              </span>
            ) : null}
          </div>
          {points.length > 1 ? (
            <div className={styles.effortStep}>
              {point ? effortStep(points, index) : "No shared cost for this effort"}
            </div>
          ) : null}
        </div>
      ) : null}
      {entry.variants.length < 2 ? (
        <p className={styles.effortNone}>One effort</p>
      ) : (
        <GraphToggle
          legend={named ? `${name} reasoning effort` : "Reasoning effort"}
          options={[
            { key: BEST, label: "Best", title: BEST_TITLE },
            ...entry.variants.flatMap(({ model }) =>
              model.reasoning_effort == null
                ? []
                : [
                    {
                      key: model.reasoning_effort,
                      label: model.reasoning_effort,
                      title: `Intelligence ${formatScore(model.scores.intelligence_score)}`,
                    },
                  ],
            ),
          ]}
          selectedKey={entry.effort ?? BEST}
          onSelect={(key) => selectModelSheetEffort(entry.slot, key === BEST ? null : key)}
          onPreview={(key) =>
            onPreview(
              key == null
                ? null
                : {
                    slot: entry.slot,
                    effort: key === BEST ? entryEffort({ ...entry, effort: null }) : key,
                  },
            )
          }
        />
      )}
    </div>
  );
}

/** Describe the chosen effort's step up from the effort below it; the lowest effort describes the whole ladder instead. */
function effortStep(points: readonly EffortPoint[], index: number) {
  const [from, to] =
    index > 0 ? [points[index - 1]!, points[index]!] : [points[0]!, points.at(-1)!];
  const gain = to.intelligence - from.intelligence;
  return (
    <>
      <span>
        {from.effort} → {to.effort}
      </span>
      <span>
        {gain < 0 ? "−" : "+"}
        {Math.abs(gain).toFixed(1)} points at {formatResourceRatio(to.cost / from.cost)} the cost
      </span>
    </>
  );
}
