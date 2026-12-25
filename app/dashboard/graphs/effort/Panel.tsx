"use client";

/** Effort: the strongest models' reasoning efforts, and those of any model the find field brings in, as star bars from zero on one shared scale, for a score or the leaderboard's Cost×, Time×, or Tokens×: each model is a group of rows, its efforts from max at the top to low, each the row charts' trail lit toward the star at its value in its lab's colour, with its effort's name at its left and its value past the star. Beside the plot stands each model's name, or on a phone a line over its rows, so every model fits one vertical scroll. */

import { group } from "d3-array";
import { scaleLinear, scaleSqrt } from "d3-scale";
import { memo, useMemo, useState } from "react";

import { clamp01 } from "../../../../src/model-atlas/math-utils";
import { strongestVariant } from "../../../../src/model-atlas/stats/model-variants";
import { formatRatioTick, formatResourceRatio } from "../../../shared/resource-ratio-display";
import { UNSPECIFIED_EFFORT } from "../../shared/model-filters";
import { mix, REORDER_MS, useGlide } from "../../shared/motion";
import { providerChartColor, providerDisplayName, providerLogo } from "../../shared/provider-theme";
import type { DashboardUrlState } from "../../url-state";
import { useUrlState } from "../../use-url-state";
import {
  type ChartData,
  type ChartVariant,
  findDocuments,
  findId,
  findSuggestion,
  NOTHING_FOUND,
  topAndFound,
} from "../chart-data";
import {
  ChartFind,
  chartFindMatches,
  foundModelsPhrase,
  lastLocated,
  useChartFind,
} from "../ChartFind";
import { InstrumentReadout, type ReadoutFigure } from "../ChartReadout";
import { FigureRegion } from "../FigureRegion";
import { formatTooltipScore } from "../format";
import { GraphToggle } from "../GraphToggle";
import { starGuide, usePick, XAxisGuides } from "../plot/Interaction";
import { CHART_WIDTH, monoWidth, plotBoundsFor, XAxisTicks } from "../plot/Primitives";
import {
  BAR_STAR_SCALE,
  clippedName,
  QUIET,
  RowLabel,
  rowNameBox,
  ROWS_ABOVE_HORIZON,
  Trail,
} from "../plot/RowChart";
import { MUTED_STAR_GLOW } from "../plot/sky-renderer";
import { type FigureStar, SkyFigure, StarMarks } from "../plot/SkyFigure";
import { useChartLayout } from "../use-chart-layout";

import graphs from "../graphs.module.css";

// Each measure under its link's name, `/effort?measure=time`, named as the leaderboard's column and, in the readout, as a word; a score reads 0–100 and a ratio is a multiple of the benchmark medians.
type Metric = {
  key: DashboardUrlState["effort-measure"];
  label: string;
  word: string;
  kind: "score" | "ratio";
  read: (variant: ChartVariant) => number | null;
};
const INTELLIGENCE: Metric = {
  key: "intelligence",
  label: "Intelligence",
  word: "Intelligence",
  kind: "score",
  read: (variant) => variant.intelligence,
};
const AGENTIC: Metric = {
  key: "agentic",
  label: "Agentic",
  word: "Agentic",
  kind: "score",
  read: (variant) => variant.agentic,
};
const COST: Metric = {
  key: "cost",
  label: "Cost×",
  word: "Cost",
  kind: "ratio",
  read: (variant) => variant.ratios.cost,
};
const TIME: Metric = {
  key: "time",
  label: "Time×",
  word: "Time",
  kind: "ratio",
  read: (variant) => variant.ratios.time,
};
const TOKENS: Metric = {
  key: "tokens",
  label: "Tokens×",
  word: "Tokens",
  kind: "ratio",
  read: (variant) => variant.ratios.tokens,
};
const METRICS = [INTELLIGENCE, AGENTIC, COST, TIME, TOKENS];

// Each effort is a row `pitch` tall with its star on the row's centre line; groups stand `groupGap` apart, and on a phone a group's rows sit under its name's line, `label` tall; with no group the plot keeps `leastBody` for its message.
const ROWS = { pitch: 14, label: 22, groupGap: 15, leastBody: 48 };
// Beside the plot a model's logo and name take a column this wide, the name clipped to about `characters` of the row name's characters; the effort names stand between it and the plot, ending `EFFORT_GAP` short of it, and on a phone, where the name sits over its rows, they alone take the left margin.
const NAME = { column: 200, characters: 24 };
const EFFORT_GAP = 6;
// The top margin holds the median's name and the bottom one the axis, as the other row charts set theirs.
const MARGIN = { top: 18, right: 8, bottom: 30 };
// A value reads this far past its star, clear of the star's glow, and the longest line stops short of the plot's right edge by room for the longest value and its halo, five characters such as `0.54×` or `100.0`.
const VALUE_GAP = 10;
const VALUE_ROOM = VALUE_GAP + monoWidth("0.54×", "caption") + 2;
// A ratio axis steps 1, 2, 5 through each decade from 1× up, with 0.5× its only step beneath, since the square root packs smaller steps against zero; two tick labels keep this much room between them.
const RATIO_STEPS = [0.5, ...[1, 10, 100].flatMap((decade) => [decade, 2 * decade, 5 * decade])];
const TICK_ROOM = 32;
// A ratio of 1× is the benchmark median the leaderboard's ratios measure from, where Pareto draws its dashed guide too.
const MEDIAN_RATIO = 1;

export const EffortPanel = memo(function EffortPanel({ data }: { data: ChartData }) {
  const [measure, setMeasure] = useUrlState("effort-measure");
  const documents = useMemo(() => findDocuments(data.rows), [data.rows]);
  const [find, setFind] = useChartFind("effort-find", documents, findSuggestion, findId);
  // The find field locates leaderboard rows; the chart groups a model's efforts by the row's family.
  const familyByRow = useMemo(
    () => new Map(data.rows.map((row) => [row.key, row.family])),
    [data.rows],
  );
  const found = new Set([...find.located.keys()].map((key) => familyByRow.get(key)));
  const matches = useMemo(
    () => chartFindMatches(find, documents, findSuggestion, (row) => row.family),
    [find, documents],
  );
  const metric = METRICS.find((each) => each.key === measure)!;
  const [hovered, setHovered] = useState<string | null>(null);
  const [picked, setPicked] = usePick<string>();
  const layout = useChartLayout(CHART_WIDTH);
  // Each model's efforts the measure covers, strongest model first; a model the measure covers at none has no bars, so it gives its place to the next and a find naming it adds nothing until another measure is chosen.
  const measured = useMemo(
    () =>
      [...group(data.variants, (variant) => variant.family).values()]
        .sort((a, b) => strongest(b) - strongest(a))
        .map((family) => family.filter((variant) => metric.read(variant) != null))
        .filter((family) => family.length > 0),
    [data.variants, metric],
  );
  const { top: strongestFamilies, found: foundFamilies } = topAndFound(measured, (family) =>
    found.has(family[0]!.family),
  );
  const families = [...strongestFamilies, ...foundFamilies].sort(
    (a, b) => peak(b, metric) - peak(a, metric),
  );
  const { compact, width } = layout;
  const stacked = stack(families, compact ? ROWS.label : 0);
  const efforts =
    Math.max(
      0,
      ...families.flat().map((variant) => monoWidth(effortLabel(variant.effort), "micro")),
    ) + EFFORT_GAP;
  const bounds = plotBoundsFor(width, stacked.height, {
    ...MARGIN,
    left: compact ? efforts : NAME.column + efforts,
  });
  // A phone sets a model's name on its own line, where it fits whole; beside the rows it is cut to the name column.
  const shownName = (name: string) => (compact ? name : clippedName(name, NAME.characters));
  // The far end never passes the near one, as on a plot drawn narrower than its name column.
  const { scale, ticks } = measureAxis(
    metric,
    families.flatMap((family) => family.map((variant) => metric.read(variant)!)),
    [bounds.left, Math.max(bounds.left, bounds.right - VALUE_ROOM)],
  );
  // A family runs from its lowest effort to its highest, so its rows take it reversed, max at the top; a model's name centres on its line over its rows on a phone, else on its first row.
  const placed = families.map((family, index) => {
    const top = stacked.tops[index]!;
    return {
      id: family[0]!.family,
      model: family[0]!,
      family,
      label: compact ? top - ROWS.label / 2 : top + ROWS.pitch / 2,
      landed: 1,
      bars: [...family].reverse().map((variant, row) => {
        const value = metric.read(variant)!;
        return {
          variant,
          y: top + row * ROWS.pitch + ROWS.pitch / 2,
          end: scale(value),
          value: formatValue(metric, value),
        };
      }),
    };
  });
  // A new measure moves each row to its new place while its line stretches to its new value; a row the last measure did not show grows out from the axis.
  // A model's names and values come in as its rows land, since models that trade places would draw their text through each other.
  const groups = useGlide({
    target: placed,
    change: measure,
    ms: REORDER_MS,
    opens: true,
    between: (from, to, share) => {
      const labels = new Map(from?.map(({ id, label }) => [id, label]));
      const rows = new Map(from?.flatMap((each) => each.bars.map((bar) => [bar.variant.key, bar])));
      return to.map((each) => {
        const label = mix(labels.get(each.id), each.label, share);
        return {
          ...each,
          label,
          landed: 1 - clamp01(Math.abs(each.label - label) / ROWS.pitch),
          bars: each.bars.map((bar) => {
            const before = rows.get(bar.variant.key);
            return {
              ...bar,
              y: mix(before?.y, bar.y, share),
              end: mix(before?.end ?? bounds.left, bar.end, share),
            };
          }),
        };
      });
    },
  });
  type Bar = (typeof groups)[number]["bars"][number];
  const bars = groups.flatMap((each) => each.bars);
  // The bar the pointer picks, else the one a click holds.
  const pointed = bars.find((bar) => bar.variant.key === (hovered ?? picked));
  // The pointed bar reads its value on the axis, as every row chart's pointer does.
  const guides = pointed == null ? [] : [starGuide(pointed.end, pointed.y, pointed.value)];
  // At rest the readout spans the model found last, else the one with the highest value, the one the plot starts with.
  const foundLast = lastLocated(find.located);
  const restingId = foundLast == null ? undefined : familyByRow.get(foundLast);
  const resting = groups.find((each) => each.id === restingId) ?? groups[0];
  // Other efforts of the pointed model stay readable so the change in cost or capability can be compared in place.
  const dimmed = (id: string) =>
    pointed == null ? matches != null && !matches.has(id) : pointed.variant.family !== id;
  const light = (bar: Bar) =>
    dimmed(bar.variant.family) ? MUTED_STAR_GLOW : pointed == null || bar === pointed ? 1 : 0.62;
  const stars: FigureStar[] = groups.flatMap(({ bars: modelBars }) =>
    modelBars.map((bar, index) => ({
      key: bar.variant.key,
      x: bar.end,
      y: bar.y,
      color: providerChartColor(bar.variant.provider),
      role: pointed === bar ? "leader" : index === 0 ? "frontier" : "star",
      glow: light(bar),
      radius: pointed === bar || index === 0 ? 4 : 3,
      scale: BAR_STAR_SCALE,
    })),
  );
  const rule = (at: number) => ({ x1: at, x2: at, y1: bounds.top, y2: bounds.bottom });
  const foundPhrase = foundModelsPhrase(foundFamilies.length);
  const readout =
    pointed != null
      ? variantReadout(pointed.variant)
      : resting == null
        ? null
        : resting.family.length === 1
          ? variantReadout(resting.model)
          : spanReadout(resting.family, metric);

  return (
    <FigureRegion
      id="pareto"
      capture={{ title: "Reasoning effort", fileName: "model-atlas-effort" }}
      top={
        <>
          <GraphToggle
            legend="Measure"
            options={[...METRICS]}
            selectedKey={measure}
            onSelect={setMeasure}
          />
          <ChartFind
            label="Bring models into the Effort chart"
            find={find}
            documents={documents}
            describe={findSuggestion}
            onChange={setFind}
            nothingFound={() => NOTHING_FOUND}
          />
        </>
      }
      caption={
        <p>
          {`Compare each reasoning effort's ${metric.label} for the ${strongestFamilies.length} strongest models${foundPhrase == null ? "" : `, ${foundPhrase}`}, ordered by their highest value.`}
        </p>
      }
    >
      {readout && <InstrumentReadout label="Effort details" {...readout} />}
      <SkyFigure
        layout={layout}
        textEdges="both"
        height={stacked.height}
        bounds={bounds}
        horizon="foot"
        stars={stars}
        flare={pointed?.variant.key ?? null}
        label={`${metric.label} by reasoning effort for ${families.length} models`}
        pick={{
          stars,
          // The whole trail, from effort name through value, picks its star.
          names: groups.flatMap(({ model, label, bars: modelBars }) => [
            { key: modelBars[0]!.variant.key, ...rowNameBox(label, shownName(model.name)) },
            ...modelBars.map((bar) => ({
              key: bar.variant.key,
              left: bounds.left - EFFORT_GAP - monoWidth(effortLabel(bar.variant.effort), "micro"),
              right: bar.end + VALUE_GAP + monoWidth(bar.value, "caption"),
              top: bar.y - ROWS.pitch / 2,
              bottom: bar.y + ROWS.pitch / 2,
            })),
          ]),
          onPoint: setHovered,
          onPick: setPicked,
        }}
        onLeave={() => setHovered(null)}
        underlay={
          <>
            {ticks.map(({ tick, median }) =>
              median ? (
                <line
                  key={tick}
                  className={graphs.medianAxis}
                  {...rule(scale(tick))}
                  strokeDasharray="3 4"
                />
              ) : null,
            )}
            {stars.map(({ key, x, y, color, glow }) => (
              <g key={key} className={graphs.dims} opacity={glow}>
                <Trail from={bounds.left} to={x} y={y} color={color} />
              </g>
            ))}
          </>
        }
      >
        {families.length === 0 ? (
          <text
            className={graphs.axisLabel}
            x={(bounds.left + bounds.right) / 2}
            y={(bounds.top + bounds.bottom) / 2}
            textAnchor="middle"
          >
            {data.variants.length === 0
              ? NOTHING_FOUND
              : `No model the dashboard's filters admit reports ${metric.label}.`}
          </text>
        ) : null}
        {/* The scale reads along the foot and the median names its line at the top, as Pareto reads its axis and its vertical median. */}
        <XAxisTicks
          ticks={ticks.map(({ tick }) => tick)}
          xPoint={scale}
          y={bounds.bottom}
          format={(value) => ticks.find(({ tick }) => tick === value)!.label}
          readings={guides.map(({ reading }) => reading)}
          keyPrefix="effort"
        />
        {ticks.map(({ tick, median }) =>
          median ? (
            <text
              key={tick}
              className={graphs.medianLabel}
              x={scale(tick)}
              y={bounds.top - 6}
              textAnchor="middle"
            >
              MED
            </text>
          ) : null,
        )}
        <StarMarks stars={stars} />
        {groups.map(({ id, model, label, landed, bars: modelBars }) => (
          <g key={id} opacity={landed}>
            {modelBars.map((bar) => (
              <text
                key={bar.variant.key}
                className={`${graphs.plotNote} ${graphs.dims}`}
                data-pointed={bar === pointed || undefined}
                x={bounds.left - EFFORT_GAP}
                y={bar.y}
                dy="0.35em"
                textAnchor="end"
                opacity={dimmed(id) ? QUIET.text : undefined}
              >
                {effortLabel(bar.variant.effort)}
              </text>
            ))}
            <g className={graphs.partedText}>
              <RowLabel
                y={label}
                name={shownName(model.name)}
                provider={model.provider}
                dimmed={dimmed(id)}
              />
            </g>
          </g>
        ))}
        {pointed == null ? null : (
          <XAxisGuides
            color={providerChartColor(pointed.variant.provider)}
            bottom={bounds.bottom}
            guides={guides}
          />
        )}
        {/* A paper outline parts each value from the guides behind it. */}
        <g className={graphs.partedText}>
          {groups.map(({ id, landed, bars: modelBars }) => (
            <g key={id} opacity={landed}>
              {modelBars.map((bar) => (
                <text
                  key={bar.variant.key}
                  className={`${graphs.plotValue} ${graphs.dims}`}
                  x={bar.end + VALUE_GAP}
                  y={bar.y}
                  dy="0.35em"
                  fillOpacity={dimmed(id) ? QUIET.text : undefined}
                  pointerEvents="none"
                >
                  {bar.value}
                </text>
              ))}
            </g>
          ))}
        </g>
      </SkyFigure>
    </FigureRegion>
  );
});

/** Each group's first row's top, under its name's line `head` tall where it has one, and the plot's height to hold them all. */
function stack(families: readonly ChartVariant[][], head: number) {
  const tops: number[] = [];
  let next = MARGIN.top;
  for (const family of families) {
    tops.push(next + head);
    next += head + family.length * ROWS.pitch + ROWS.groupGap;
  }
  return {
    tops,
    height: Math.max(next, MARGIN.top + ROWS.leastBody) + ROWS_ABOVE_HORIZON + MARGIN.bottom,
  };
}

/** The measure's scale over `range`, left to right, every line running from zero, with the median's tick flagged, since its line and name stand apart from the grid. A score's scale is linear. A ratio's follows the square root, so lengths still order and compare from zero while a cheap model's efforts stay readable beside one many times costlier: 4× runs twice as long as 1×. */
function measureAxis(metric: Metric, values: number[], range: [number, number]) {
  if (metric.kind === "ratio") {
    const peak = Math.max(1, ...values);
    // The scale ends on the first step at or past the highest value, so a line frames the longest bar as 100 frames a score.
    const scale = scaleSqrt()
      .domain([0, RATIO_STEPS.find((step) => step >= peak) ?? peak])
      .range(range);
    // Zero and each step inside the domain, outward, skipping any whose label would crowd the one before; the median always stands, displacing the step before it instead, since its dashed line needs its name.
    const ticks = [0, ...RATIO_STEPS]
      .filter((tick) => tick <= scale.domain()[1]!)
      .reduce<number[]>((kept, tick) => {
        if (kept.length === 0 || scale(tick) - scale(kept.at(-1)!) >= TICK_ROOM)
          return [...kept, tick];
        return tick === MEDIAN_RATIO && kept.length > 1 ? [...kept.slice(0, -1), tick] : kept;
      }, []);
    return {
      scale,
      ticks: ticks.map((tick) => ({
        tick,
        label: formatRatioTick(tick),
        median: tick === MEDIAN_RATIO,
      })),
    };
  }
  const scale = scaleLinear()
    .domain([0, Math.max(1, ...values)])
    .range(range)
    .nice();
  const label = scale.tickFormat(5, "~f");
  return {
    scale,
    ticks: scale.ticks(5).map((tick) => ({ tick, label: label(tick), median: false })),
  };
}

function strongest(family: readonly ChartVariant[]): number {
  return strongestVariant(
    family.map((variant) => ({
      reasoning_effort: variant.effort,
      scores: { intelligence_score: variant.intelligence },
    })),
  ).scores.intelligence_score;
}

function peak(family: readonly ChartVariant[], metric: Metric): number {
  return Math.max(...family.map((variant) => metric.read(variant) ?? 0));
}

function variantReadout(variant: ChartVariant) {
  return {
    name: variant.name,
    logo: providerLogo(variant.provider),
    detail: [providerDisplayName(variant.provider), `${effortName(variant.effort)} effort`],
    figures: METRICS.flatMap((metric): ReadoutFigure[] => {
      const value = metric.read(variant);
      return value == null ? [] : [{ value: formatValue(metric, value), label: metric.word }];
    }),
  };
}

/** A model from its highest effort to its lowest, as its rows run: the Intelligence and the measure shown at each end, or its Cost× while the measure is Intelligence. */
function spanReadout(family: readonly ChartVariant[], metric: Metric) {
  const high = family.at(-1)!;
  const low = family[0]!;
  return {
    name: high.name,
    logo: providerLogo(high.provider),
    detail: [
      providerDisplayName(high.provider),
      `${effortName(high.effort)} to ${effortName(low.effort)} effort`,
    ],
    figures: [INTELLIGENCE, metric === INTELLIGENCE ? COST : metric].flatMap(
      (each): ReadoutFigure[] => {
        const from = each.read(high);
        const to = each.read(low);
        return from == null || to == null
          ? []
          : [{ value: `${formatValue(each, from)} → ${formatValue(each, to)}`, label: each.word }];
      },
    ),
  };
}

function formatValue(metric: Metric, value: number): string {
  return metric.kind === "ratio" ? formatResourceRatio(value) : formatTooltipScore(value);
}

// An effort's name at the left of its row, capitalized, `xhigh` as `Xhigh`; an unspecified effort carries none.
function effortLabel(effort: string | null): string {
  return effort == null ? "" : effort[0]!.toUpperCase() + effort.slice(1);
}

/** An effort as the leaderboard names it, `UNSPECIFIED_EFFORT` for an unlabelled variant. */
function effortName(effort: string | null): string {
  return effort ?? UNSPECIFIED_EFFORT;
}
