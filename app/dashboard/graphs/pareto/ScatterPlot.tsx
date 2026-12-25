"use client";

/** Pareto's plot: its axes and their distribution strips, the frontier's horizon, names, the pointed star and its guides, the lines between a model's efforts, and the readout. */

import { greatest, median, quantileSorted } from "d3-array";
import { scaleLinear, scaleLog } from "d3-scale";
import {
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { canonicalModelKey } from "../../../../src/model-atlas/identity/normalization";
import { clamp } from "../../../../src/model-atlas/math-utils";
import { modelVariantKey } from "../../../../src/model-atlas/stats/model-variants";
import type { ModelAtlasModel } from "../../../../src/model-atlas/stats/types";
import { openModelSheet } from "../../model-sheet/open";
import {
  DirectionArrow,
  MedianCross,
  medianReadingBoxes,
  XAxisTicks,
  YAxisTicks,
  YAxisTitle,
} from "../../plot/Axes";
import {
  CHART_WIDTH,
  horizonAcross,
  type Margin,
  monoWidth,
  plotBoundsFor,
  polylineSegments,
  scatterChartMargin,
  stableSvgNumber,
  stableSvgScale,
  starConnectorSegments,
  starMarkRadius,
} from "../../plot/geometry";
import { Horizon } from "../../plot/Horizon";
import {
  CursorCapture,
  CursorProjectionLayer,
  markHighlight,
  pickAt,
  pickNames,
  pointerPosition,
  PointHitTarget,
} from "../../plot/Interaction";
import {
  boxesMeet,
  calloutLabelPlacements,
  type CalloutLayout,
  labelBounds,
  labelBoxes,
  NAME_CLEARANCE,
  placeInSky,
  type PointLabelPlacement,
  type SkyLayout,
} from "../../plot/label-placement";
import { LabelMasks, TextPointLabel, useLabelSizes } from "../../plot/PointLabels";
import { MUTED_STAR_GLOW, type SkyPlotScene } from "../../plot/sky-renderer";
import { SkyPlot } from "../../plot/SkyPlot";
import { starCore, StarGlows } from "../../plot/Stars";
import { useChartLayout } from "../../plot/use-chart-layout";
import { signedDelta } from "../../shared/format";
import {
  modelLogo,
  modelName,
  reasoningVariantGroups,
  shortLabel,
} from "../../shared/model-display";
import { useFadeOnChange } from "../../shared/motion";
import { paretoFrontier } from "../../shared/pareto-frontier";
import { providerChartColor, providerDisplayName } from "../../shared/provider-theme";
import { formatRatioTick, formatResourceRatio } from "../../shared/resource-ratio";
import type { LocatedModels } from "../ChartFind";
import { InstrumentReadout } from "../ChartReadout";
import { type ParetoRow, strongestRowByFamily } from "./analysis";
import type { ParetoFacts } from "./presentation";

import plotStyles from "../../plot/plot.module.css";
import pareto from "./pareto.module.css";

type ScatterMetric = {
  /** What the X axis measures, as a frontier step names its trade: `6.3× cost`, `−12.3 Speed Score`. */
  noun: string;
  get: (row: ParetoRow) => number;
  format: (value: number) => string;
  xHigherIsBetter?: boolean;
  /** Only a ratio axis is logarithmic, so its ticks print as exact steps (`1×`) while readings keep `format`. */
  logarithmic?: boolean;
};

const PLOT_EDGE_GUTTER = 20;
const DIRECTION_LABEL_WIDTH = 82;
const DIRECTION_LABEL_HEIGHT = 32;
// Reserve room above the highest score for full model callouts.
const PLOT_TOP_GUTTER = 48;
const MEDIAN_LABEL_CLEARANCE = 64;
// An axis's spread straddles the plot's edge this far either side, so its whisker is the axis line; the axis's tick marks and inset scale labels take it as their `tickGap` so none crosses the box.
const SPREAD_HALF_WIDTH = 4;
const HOVER_EXIT_DELAY_MS = 150;

export function ParetoScatterPlot({
  rows,
  metric,
  xDomain,
  xTicks,
  yDomain,
  yTicks,
  yAxisLabel,
  formatScore,
  keyPrefix,
  ariaLabel,
  getFacts,
  connectReasoningVariants,
  margin,
  matches,
  located,
}: {
  rows: ParetoRow[];
  metric: ScatterMetric;
  xDomain: [number, number];
  xTicks: number[];
  yDomain: [number, number];
  yTicks: number[];
  yAxisLabel: string;
  formatScore: (value: number) => string;
  keyPrefix: string;
  ariaLabel: string;
  getFacts: (row: ParetoRow) => ParetoFacts;
  connectReasoningVariants: boolean;
  margin: Margin;
  /** The model families, by `canonicalModelKey`, that the find field's query matches, or `null` while it holds none. */
  matches: ReadonlySet<string> | null;
  located: LocatedModels;
}) {
  const { plotHost, width, compact } = useChartLayout(CHART_WIDTH);
  const height = compact ? 400 : clamp(width * 0.46, 560, 720);
  const [highlightedVariantKey, setHighlightedVariantKey] = useVariantHighlight();
  // The star a click or tap picked, which stays lit while the pointer is elsewhere; a hovered or focused star shows over it.
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);
  const guideMaskId = useId();
  const leaderMaskId = useId();
  // The axes take their new values where they stand, while the stars and their names travel.
  const xAxisRef = useFadeOnChange<SVGGElement>(keyPrefix);
  const yAxisRef = useFadeOnChange<SVGGElement>(yAxisLabel);
  const baseMargin = scatterChartMargin(margin, compact);
  // A native score can need more room than the compact three-digit scale, especially with a percent sign.
  const chartMargin = compact
    ? {
        ...baseMargin,
        left: Math.max(
          baseMargin.left,
          ...yTicks.map((tick) => 18 + monoWidth(formatScore(tick), "micro")),
        ),
      }
    : baseMargin;
  const plot = plotBoundsFor(width, height, chartMargin);
  const edgeGutter = compact ? 12 : PLOT_EDGE_GUTTER;
  const topGutter = compact ? 24 : PLOT_TOP_GUTTER;
  const x = (metric.logarithmic ? scaleLog().base(10) : scaleLinear())
    .domain(xDomain)
    .range([plot.left + edgeGutter, plot.right - edgeGutter])
    .clamp(true);
  const y = scaleLinear()
    .domain(yDomain)
    .range([plot.bottom - edgeGutter, plot.top + topGutter])
    .clamp(true);
  const xPoint = stableSvgScale(x);
  const yPoint = stableSvgScale(y);
  const frontier = paretoFrontier(rows, {
    x: { get: metric.get, goal: metric.xHigherIsBetter ? "maximize" : "minimize" },
    y: { get: (row) => row.score, goal: "maximize" },
  });
  const metricValues = rows.map(metric.get);
  const medianMetric = median(metricValues) ?? xDomain[0];
  const scores = rows.map((row) => row.score);
  const medianScore = median(scores) ?? yDomain[0];
  const medianXLabel = `MED ${metric.format(medianMetric)}`;
  const medianYLabel = `MED ${formatScore(medianScore)}`;
  const frontierRows = new Set(frontier);
  const frontierPoints = frontier.map((row) => ({
    x: xPoint(metric.get(row)),
    y: yPoint(row.score),
  }));
  // Away from the better side the best score reached holds; on the better side nothing has been reached, so the edge falls away.
  const rim = horizonAcross(frontierPoints, plot, metric.xHigherIsBetter ? "right" : "left");
  // The frontier step being read, by the position of the model it reaches.
  const [activeStep, setActiveStep] = useState<number | null>(null);
  /** One step's trade, worded as the sheet's effort steps are: the signed score change, at the X change, a multiple on log axes and a signed amount on linear ones. */
  const stepTrade = (from: ParetoRow, to: ParetoRow) => {
    const [fromX, toX] = [metric.get(from), metric.get(to)];
    const change = metric.logarithmic
      ? formatResourceRatio(toX / fromX)
      : `${toX < fromX ? "−" : "+"}${metric.format(Math.abs(toX - fromX))}`;
    return { gain: signedDelta(to.score - from.score), at: change };
  };
  // A mid-scoring model's star is 6px wide, or 5px on compact layouts.
  const [minMarkRadius, maxMarkRadius] = compact ? [1.75, 3.25] : [2, 3.75];
  const markRadius = (row: ParetoRow) => starMarkRadius(row.model, minMarkRadius, maxMarkRadius);
  const reasoningGroups = connectReasoningVariants
    ? reasoningVariantGroups(rows, (row) => row.model)
    : [];
  const reasoningGroupByRow = new Map(
    reasoningGroups.flatMap((group) => group.variants.map((row) => [row, group.key] as const)),
  );
  const family = (row: ParetoRow) => canonicalModelKey(row.model);
  // Each located family is named and flared at its highest-scoring row.
  const strongestRows = strongestRowByFamily(rows);
  const activeRow = rows.find(
    (row) => modelVariantKey(row.model) === (highlightedVariantKey ?? pinnedKey),
  );
  const activeVariantKey = activeRow == null ? null : modelVariantKey(activeRow.model);
  // The pointer's guides drop from the pointed star, so they always meet the star whose name is lit.
  const projection =
    activeRow == null
      ? null
      : {
          x: xPoint(metric.get(activeRow)),
          y: yPoint(activeRow.score),
          facts: getFacts(activeRow),
        };
  const activeReasoningGroup =
    activeRow == null ? null : (reasoningGroupByRow.get(activeRow) ?? null);
  // Place the hovered family's labels first so every connected effort remains identifiable.
  const highlightedRows =
    reasoningGroups.find((group) => group.key === activeReasoningGroup)?.variants ??
    (activeRow == null ? [] : [activeRow]);
  const labeledRows = [
    ...new Set([
      ...highlightedRows,
      ...[...located.keys()].flatMap((key) => strongestRows.get(key) ?? []),
      ...frontier,
    ]),
  ];
  const isHighlighted = (row: ParetoRow) =>
    activeReasoningGroup == null
      ? modelVariantKey(row.model) === activeVariantKey
      : reasoningGroupByRow.get(row) === activeReasoningGroup;
  // A focused model dims every other one; while the find field holds a query, the families it matches stay lit and the rest dim.
  const dimmed = (row: ParetoRow) =>
    activeVariantKey != null ? !isHighlighted(row) : matches != null && !matches.has(family(row));
  const { svgRef, labelSizes } = useLabelSizes(
    labeledRows.map((row) => shortLabel(row.model)).join("\0"),
    compact,
  );
  const nameRequest = (row: ParetoRow) => ({
    key: modelVariantKey(row.model),
    label: shortLabel(row.model),
    size: labelSizes[shortLabel(row.model)],
    cx: xPoint(metric.get(row)),
    cy: yPoint(row.score),
    radius: markRadius(row),
  });
  // Protect the corner direction glyph and caption and the medians' names from both text and leaders.
  const directionBox = {
    left: metric.xHigherIsBetter ? plot.right - DIRECTION_LABEL_WIDTH : plot.left,
    right: metric.xHigherIsBetter ? plot.right : plot.left + DIRECTION_LABEL_WIDTH,
    top: plot.top,
    bottom: plot.top + DIRECTION_LABEL_HEIGHT,
  };
  const medianBoxes = medianReadingBoxes(xPoint(medianMetric), yPoint(medianScore), plot, [
    medianXLabel,
    medianYLabel,
  ]);
  const reservedBoxes = [directionBox, ...medianBoxes];
  const horizon = polylineSegments(rim);
  const callout = (row: ParetoRow, placements: ReadonlyMap<string, PointLabelPlacement>) => {
    const key = modelVariantKey(row.model);
    const label = shortLabel(row.model);
    return {
      key,
      row,
      label,
      cx: xPoint(metric.get(row)),
      cy: yPoint(row.score),
      placement: placements.get(key),
      size: labelSizes[label],
    };
  };
  const rises: "left" | "right" = metric.xHigherIsBetter ? "left" : "right";
  const skyNames = {
    bounds: labelBounds(plot),
    segments: horizon,
    rises,
    clearance: NAME_CLEARANCE.compact,
  };
  // On a phone every frontier model is named: in the open sky beside the frontier, or under it where the sky has no room or would set the name nearer another frontier star than its own, on a leader where it cannot sit close and never within the name clearance of another.
  const skyKey = compact
    ? JSON.stringify({
        ...skyNames,
        labels: frontier.map(nameRequest),
        reserved: reservedBoxes,
      } satisfies SkyLayout)
    : null;
  const skyPlacements = useMemo(
    () =>
      skyKey == null ? new Map<string, PointLabelPlacement>() : placeInSky(JSON.parse(skyKey)),
    [skyKey],
  );
  // A phone's frontier names keep their sky places even while pointed, since a name that moved away would leave the finger or cursor that picked it, which would then pick another.
  const skyNamed = compact ? frontier : [];
  const skyCallouts = skyNamed.map((row) => callout(row, skyPlacements));
  const searchedRows = labeledRows.filter((row) => !skyNamed.includes(row));
  // Pointer projections rerender this chart; only changed label geometry should run the search.
  // On a phone the names left to place, a lit model's other efforts and found models, go beside their own stars and keep clear only of lit names, since a dimmed name in their way gives way to them. Wider plots search for every name.
  const layoutKey = compact
    ? JSON.stringify({
        ...skyNames,
        labels: searchedRows.map(nameRequest),
        reserved: [
          ...reservedBoxes,
          ...labelBoxes(
            skyCallouts.filter(({ row }) => !dimmed(row)),
            0,
          ),
        ],
      } satisfies SkyLayout)
    : JSON.stringify({
        bounds: labelBounds(plot),
        reservedBoxes,
        obstacles: rows.map((row) => ({
          key: modelVariantKey(row.model),
          cx: xPoint(metric.get(row)),
          cy: yPoint(row.score),
          radius: markRadius(row),
          weight: activeReasoningGroup != null && !highlightedRows.includes(row) ? 0.15 : 1,
        })),
        segments: [
          ...horizon,
          ...reasoningGroups
            .filter((group) => group.key === activeReasoningGroup)
            .flatMap((group) =>
              polylineSegments(
                group.variants.map((row) => ({
                  x: xPoint(metric.get(row)),
                  y: yPoint(row.score),
                })),
              ),
            ),
        ],
        labels: labeledRows.map((row, index) => ({
          ...nameRequest(row),
          hasGuides: row === activeRow,
          priority: labeledRows.length - index,
        })),
      } satisfies CalloutLayout);
  const placementCache = useRef(new Map<string, Map<string, PointLabelPlacement>>());
  const labelPlacements = useMemo(() => {
    const cache = placementCache.current;
    const cached = cache.get(layoutKey);
    if (cached) return cached;
    const placements = compact
      ? placeInSky(JSON.parse(layoutKey))
      : calloutLabelPlacements(JSON.parse(layoutKey));
    // Retain at most one layout per displayed point plus the resting view; geometry changes use new keys.
    while (cache.size >= rows.length + 1) cache.delete(cache.keys().next().value!);
    cache.set(layoutKey, placements);
    return placements;
  }, [layoutKey, rows.length, compact]);
  const searchedCallouts = searchedRows.map((row) => callout(row, labelPlacements));
  const litBoxes = labelBoxes(
    searchedCallouts.filter(({ row }) => !dimmed(row)),
    0,
  );
  // A dimmed sky name under a lit name gives way while the light lasts, rather than show through it.
  const callouts = [
    ...searchedCallouts,
    ...skyCallouts.filter(
      (name) =>
        !dimmed(name.row) ||
        !labelBoxes([name], 0).some((box) => litBoxes.some((lit) => boxesMeet(box, lit))),
    ),
  ];
  // The pointer picks one star at a time, so its guides, colour, and name always agree.
  const starAt = (event: ReactMouseEvent<SVGSVGElement>) =>
    pickAt(
      pointerPosition(event),
      plot,
      rows.map((row) => ({
        key: modelVariantKey(row.model),
        x: xPoint(metric.get(row)),
        y: yPoint(row.score),
      })),
      pickNames(callouts),
    );
  // A click or tap pins the star it picks, the same on desktop and phones; picking the pinned star again opens its sheet, and picking empty sky lets the pin go.
  const pin = (event: ReactMouseEvent<SVGSVGElement>) => {
    const key = starAt(event);
    const row = rows.find((candidate) => modelVariantKey(candidate.model) === key);
    if (row != null && key === pinnedKey) openModelSheet(row.model);
    else setPinnedKey(key);
  };
  const matched = (row: ParetoRow) =>
    activeVariantKey == null && matches?.has(family(row)) === true;
  const muted = activeVariantKey != null || matches != null;
  const variantClass = (row: ParetoRow) =>
    [
      plotStyles.reasoningVariantPoint,
      dimmed(row)
        ? plotStyles.reasoningVariantPointMuted
        : activeVariantKey == null
          ? ""
          : plotStyles.reasoningVariantPointActive,
      modelVariantKey(row.model) === activeVariantKey
        ? plotStyles.reasoningVariantPointSelected
        : "",
    ]
      .filter(Boolean)
      .join(" ");
  const reasoningVariantLines = reasoningGroups.map((group) => ({
    key: group.key,
    color: providerChartColor(group.variants[0]!.model.provider),
    segments: starConnectorSegments(
      group.variants.map((row) => ({
        cx: xPoint(metric.get(row)),
        cy: yPoint(row.score),
        radius: markRadius(row),
      })),
    ),
  }));
  const activeHighlightColor =
    activeRow == null ? undefined : providerChartColor(activeRow.model.provider);
  const leader = greatest(frontier, (row) => row.score);
  const sky: SkyPlotScene = {
    width,
    height,
    bounds: plot,
    altitude: true,
    view: keyPrefix,
    stars: rows.map((row) => ({
      key: modelVariantKey(row.model),
      x: xPoint(metric.get(row)),
      y: yPoint(row.score),
      color: providerChartColor(row.model.provider),
      // A star a find query matches takes the frontier's rays, so it stands out of the dimmed field.
      role: row === leader ? "leader" : frontierRows.has(row) || matched(row) ? "frontier" : "star",
      scale: frontierRows.has(row) ? 1.12 : markRadius(row) / (compact ? 2.25 : 2.65),
      glow: dimmed(row) ? MUTED_STAR_GLOW : 1,
    })),
    flare: activeVariantKey,
    found: [...located].flatMap(([key, at]) => {
      const row = strongestRows.get(key);
      return row == null ? [] : [{ key: modelVariantKey(row.model), at }];
    }),
    compact,
  };
  // The readout names the frontier step or star under the pointer, and rests on the frontier's best-scoring model.
  const readoutRow = (activeStep == null ? undefined : frontier[activeStep]) ?? activeRow ?? leader;
  const previous = readoutRow == null ? undefined : frontier[frontier.indexOf(readoutRow) - 1];

  return (
    <>
      {readoutRow != null && (
        <ParetoReadout
          model={readoutRow.model}
          facts={readoutRow === activeRow && projection ? projection.facts : getFacts(readoutRow)}
          step={
            previous == null
              ? null
              : { ...stepTrade(previous, readoutRow), from: shortLabel(previous.model) }
          }
          unpin={
            modelVariantKey(readoutRow.model) === pinnedKey ? () => setPinnedKey(null) : undefined
          }
        />
      )}
      <div
        {...plotHost}
        className={plotStyles.chartWrap}
        role="group"
        aria-label={`${ariaLabel} viewport`}
        tabIndex={0}
      >
        <SkyPlot
          scene={sky}
          horizon={
            <Horizon
              across="window"
              rim={rim}
              leader={frontierPoints.at(metric.xHigherIsBetter ? 0 : -1) ?? null}
              muted={muted}
              width={width}
              bounds={plot}
              view={keyPrefix}
            />
          }
        >
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={ariaLabel}
            ref={svgRef}
            style={highlightedVariantKey == null ? undefined : { cursor: "pointer" }}
            onPointerMove={(event) => {
              if (event.pointerType !== "touch") setHighlightedVariantKey(starAt(event));
            }}
            onPointerLeave={(event) => {
              if (event.pointerType !== "touch") setHighlightedVariantKey(null);
            }}
            onClick={pin}
          >
            <defs>
              <LabelMasks
                guideId={guideMaskId}
                leaderId={leaderMaskId}
                width={width}
                height={height}
                labels={callouts}
              />
            </defs>
            <CursorCapture bounds={plot} />
            <g ref={yAxisRef}>
              <YAxisTicks
                ticks={yTicks}
                yPoint={yPoint}
                x={plot.left}
                format={formatScore}
                keyPrefix={keyPrefix}
                tickGap={SPREAD_HALF_WIDTH}
                reading={projection?.y}
              />
              <YAxisTitle
                height={height}
                margin={chartMargin}
                title={yAxisLabel}
                compact={compact}
              />
            </g>
            <g ref={xAxisRef}>
              <XAxisTicks
                ticks={xTicks}
                xPoint={xPoint}
                y={plot.bottom}
                format={metric.logarithmic ? formatRatioTick : metric.format}
                keyPrefix={keyPrefix}
                labelMinGap={62}
                tickGap={SPREAD_HALF_WIDTH}
                readings={
                  projection == null
                    ? []
                    : [
                        {
                          x: projection.x,
                          text: projection.facts[1].value,
                          anchor: "middle",
                        },
                      ]
                }
              />
              <g mask={`url(#${guideMaskId})`}>
                {metric.logarithmic ? (
                  <line
                    className={plotStyles.medianAxis}
                    x1={xPoint(1)}
                    x2={xPoint(1)}
                    y1={plot.top}
                    y2={plot.bottom}
                    strokeDasharray="3 4"
                    aria-label="1× benchmark-median resource use"
                  />
                ) : null}
                <MedianCross
                  x={xPoint(medianMetric)}
                  y={yPoint(medianScore)}
                  bounds={plot}
                  xLabel={
                    projection &&
                    Math.abs(projection.x - xPoint(medianMetric)) < MEDIAN_LABEL_CLEARANCE
                      ? ""
                      : medianXLabel
                  }
                  yLabel={medianYLabel}
                />
                <AxisDistribution
                  axis="y"
                  values={scores}
                  edge={plot.left}
                  point={yPoint}
                  label={yAxisLabel}
                  format={formatScore}
                />
                <AxisDistribution
                  axis="x"
                  values={metricValues}
                  edge={plot.bottom}
                  point={xPoint}
                  label={metric.noun}
                  format={metric.format}
                />
              </g>
              <DirectionArrow
                bounds={plot}
                direction={metric.xHigherIsBetter ? "upper-right" : "upper-left"}
                showLabel={!medianBoxes.some((box) => boxesMeet(directionBox, box))}
              />
            </g>
            <g key={keyPrefix} className={pareto.landingLines}>
              {reasoningVariantLines.flatMap((line) =>
                line.segments.map((segment, index) => (
                  <line
                    {...segment}
                    x1={stableSvgNumber(segment.x1)}
                    y1={stableSvgNumber(segment.y1)}
                    x2={stableSvgNumber(segment.x2)}
                    y2={stableSvgNumber(segment.y2)}
                    aria-hidden="true"
                    key={`${line.key}-${index}`}
                    className={[
                      pareto.reasoningVariantLine,
                      activeReasoningGroup != null && line.key === activeReasoningGroup
                        ? pareto.reasoningVariantLineActive
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    style={
                      {
                        "--line-color": line.color,
                      } as CSSProperties
                    }
                    vectorEffect="non-scaling-stroke"
                  />
                )),
              )}
            </g>
            {/* Each step along the frontier answers the pointer with the trade it makes; the stars' own targets sit above it. */}
            {frontier.map((row, index) => {
              if (index === 0) return null;
              const segment = {
                x1: frontierPoints[index - 1]!.x,
                y1: frontierPoints[index - 1]!.y,
                x2: frontierPoints[index]!.x,
                y2: frontierPoints[index]!.y,
              };
              return (
                <g key={`step-${modelVariantKey(row.model)}`}>
                  {activeStep === index ? (
                    <line className={pareto.frontierStep} {...segment} />
                  ) : null}
                  <line
                    className={pareto.frontierStepReach}
                    data-capture-exclude
                    {...segment}
                    onPointerEnter={() => setActiveStep(index)}
                    onPointerLeave={() => setActiveStep(null)}
                  />
                </g>
              );
            })}
            {/* Only frontier models glow; a muted effort variant loses its glow while another model is hovered. */}
            <StarGlows
              bounds={plot}
              stars={frontier.map((row) => ({
                key: modelVariantKey(row.model),
                cx: xPoint(metric.get(row)),
                cy: yPoint(row.score),
                radius: markRadius(row),
                color: providerChartColor(row.model.provider),
                emphasis: "frontier",
                opacity: dimmed(row) ? 0 : 1,
              }))}
            />
            {rows.map((row) => {
              const cx = xPoint(metric.get(row));
              const cy = yPoint(row.score);
              const model = row.model;
              const variantKey = modelVariantKey(row.model);
              return (
                <g
                  className={variantClass(row)}
                  key={modelVariantKey(row.model)}
                  data-star={modelVariantKey(row.model)}
                >
                  <circle
                    className={`${plotStyles.starCore} ${plotStyles.datavizPoint}`}
                    cx={cx}
                    cy={cy}
                    {...starCore(markRadius(row), providerChartColor(model.provider))}
                    opacity={frontierRows.has(row) ? 1 : 0.86}
                  />
                  <PointHitTarget
                    cx={cx}
                    cy={cy}
                    model={model}
                    onActiveChange={(active) =>
                      setHighlightedVariantKey(active ? variantKey : null)
                    }
                  />
                </g>
              );
            })}
            <CursorProjectionLayer
              projection={projection}
              bounds={plot}
              xLabel={projection?.facts[1].value ?? ""}
              yLabel={projection?.facts[0].value ?? ""}
              color={activeHighlightColor}
            />
            {callouts.map(({ key, row, label, cx, cy, placement }) => {
              return (
                <g
                  className={variantClass(row)}
                  key={`label-${key}`}
                  data-star-name={modelVariantKey(row.model)}
                  style={markHighlight(isHighlighted(row), row.model.provider)}
                >
                  <TextPointLabel
                    label={label}
                    cx={cx}
                    cy={cy}
                    width={width}
                    margin={chartMargin}
                    height={height}
                    xOffset={markRadius(row) + 8}
                    placement={placement}
                    leaderMask={leaderMaskId}
                  />
                </g>
              );
            })}
          </svg>
        </SkyPlot>
      </div>
    </>
  );
}

/** Bridge the small pointer gap between a point and its temporary label without retaining an abandoned hover. */
function useVariantHighlight() {
  const [key, setKey] = useState<string | null>(null);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (clearTimer.current != null) clearTimeout(clearTimer.current);
    },
    [],
  );
  const highlight = (next: string | null) => {
    if (clearTimer.current != null) clearTimeout(clearTimer.current);
    clearTimer.current = null;
    if (next == null) clearTimer.current = setTimeout(() => setKey(null), HOVER_EXIT_DELAY_MS);
    else setKey(next);
  };
  return [key, highlight] as const;
}

/** An axis carries its plotted values' spread: a box over the middle half, whiskers from it out to the lowest and highest values, and a mark at the median the median guide continues. */
function AxisDistribution({
  axis,
  values,
  edge,
  point,
  label,
  format,
}: {
  axis: "x" | "y";
  values: readonly number[];
  /** The plot edge the axis runs along: its left for `y`, its bottom for `x`. */
  edge: number;
  point: (value: number) => number;
  label: string;
  format: (value: number) => string;
}) {
  const sorted = [...values].sort((left, right) => left - right);
  const min = sorted[0]!;
  const max = sorted.at(-1)!;
  const q1 = quantileSorted(sorted, 0.25)!;
  const median = quantileSorted(sorted, 0.5)!;
  const q3 = quantileSorted(sorted, 0.75)!;
  // Marks are laid out along the axis and across it, then set as SVG x and y for the axis's direction.
  const segment = (from: number, to: number, reach: number) =>
    axis === "y"
      ? { x1: edge - reach, x2: edge + reach, y1: from, y2: to }
      : { x1: from, x2: to, y1: edge - reach, y2: edge + reach };
  const tick = (value: number, reach: number) => segment(point(value), point(value), reach);
  const boxStart = Math.min(point(q1), point(q3));
  const boxLength = Math.abs(point(q3) - point(q1));
  return (
    <g
      role="img"
      aria-label={`${label} distribution from ${format(min)} to ${format(max)}, first quartile ${format(q1)}, median ${format(median)}, and third quartile ${format(q3)}`}
    >
      <line className={pareto.axisRange} {...segment(point(min), point(q1), 0)} />
      <line className={pareto.axisRange} {...segment(point(q3), point(max), 0)} />
      <line className={pareto.axisRange} {...tick(min, SPREAD_HALF_WIDTH)} />
      <line className={pareto.axisRange} {...tick(max, SPREAD_HALF_WIDTH)} />
      <rect
        className={pareto.axisQuartiles}
        {...(axis === "y"
          ? {
              x: edge - SPREAD_HALF_WIDTH,
              y: boxStart,
              width: SPREAD_HALF_WIDTH * 2,
              height: boxLength,
            }
          : {
              x: boxStart,
              y: edge - SPREAD_HALF_WIDTH,
              width: boxLength,
              height: SPREAD_HALF_WIDTH * 2,
            })}
      />
      <line className={pareto.axisMedian} {...tick(median, SPREAD_HALF_WIDTH)} />
    </g>
  );
}

/** Pareto's readout: the model's lab and measured benchmark count, its two coordinates, and the trade from the frontier model before it. */
function ParetoReadout({
  model,
  facts: [performance, resource, measured],
  step,
  unpin,
}: {
  model: ModelAtlasModel;
  facts: ParetoFacts;
  step: { gain: string; at: string; from: string } | null;
  unpin?: () => void;
}) {
  const benchmarks = measured === 1 ? "benchmark" : "benchmarks";
  const trade = `at ${step?.at} ${resource.label}`;
  return (
    <InstrumentReadout
      label="Pareto model details"
      name={modelName(model)}
      logo={modelLogo(model)}
      detail={[
        providerDisplayName(model),
        ...(measured == null
          ? []
          : [{ full: `${measured} measured ${benchmarks}`, short: `${measured} ${benchmarks}` }]),
      ]}
      figures={[
        { value: performance.value, label: { full: performance.label, short: "score" } },
        { value: resource.value, label: resource.label },
        ...(step == null
          ? []
          : [
              {
                value: step.gain,
                label: { full: `${trade} vs ${step.from}`, short: trade },
                step: true as const,
              },
            ]),
      ]}
      open={() => openModelSheet(model)}
      unpin={unpin}
    />
  );
}
