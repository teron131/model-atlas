/** Pareto axes, resource units, and readout facts present prepared comparison rows without choosing their evidence or changing scores. */

import {
  type AxisScale,
  linearAxisScale,
  logRatioAxisScale,
  scoreAxisScale,
  steppedLinearAxisScale,
} from "../../plot/axis-scale";
import { capabilityNames } from "../../shared/benchmark-display";
import { formatScore } from "../../shared/format";
import { formatResourceRatio } from "../../shared/resource-ratio";
import {
  isNormalizedAlone,
  isScoreAxis,
  type ParetoAxisKey,
  paretoAxisValue,
  type ParetoRow,
  type PerformanceMetric,
  positiveMetric,
  readsAsPoints,
} from "./analysis";
import { formatCompact, formatDurationShort, formatMoney, formatPercentScore } from "./format";

type ParetoAxisConfig = {
  label: string;
  shortLabel: string;
  get: (row: ParetoRow) => number | null;
  format: (value: number) => string;
  normalizedLabel: string;
  xHigherIsBetter?: boolean;
  logarithmic?: boolean;
};

export const paretoAxisConfig: Record<ParetoAxisKey, ParetoAxisConfig> = {
  cost: {
    label: "Cost ↓",
    shortLabel: "Cost",
    get: (row) => paretoAxisValue(row, "cost"),
    format: formatMoney,
    normalizedLabel: "Cost× ↓",
  },
  time: {
    label: "Time ↓",
    shortLabel: "Time",
    get: (row) => paretoAxisValue(row, "time"),
    format: formatDurationShort,
    normalizedLabel: "Time× ↓",
  },
  tokens: {
    label: "Tokens ↓",
    shortLabel: "Tokens",
    get: (row) => paretoAxisValue(row, "tokens"),
    format: formatCompact,
    normalizedLabel: "Tokens× ↓",
  },
  speed: {
    label: "Speed Score",
    shortLabel: "Speed Score",
    get: (row) => paretoAxisValue(row, "speed"),
    format: formatScore,
    normalizedLabel: "Speed Score",
    xHigherIsBetter: true,
  },
  value: {
    label: "Value Score",
    shortLabel: "Value Score",
    get: (row) => paretoAxisValue(row, "value"),
    format: formatScore,
    normalizedLabel: "Value Score",
    xHigherIsBetter: true,
  },
};

const BENCHMARK_SCORE_AXIS_OPTIONS = {
  formatTick: (tick: number) => `${tick}%`,
  max: 100,
  steps: [10, 5, 2] as const,
};

export function paretoAxisConfigFor(
  axisKey: ParetoAxisKey,
  isAggregateView: boolean,
): ParetoAxisConfig {
  const axisConfig = paretoAxisConfig[axisKey];
  if (!isAggregateView || isScoreAxis(axisKey)) {
    return axisConfig;
  }
  return {
    ...axisConfig,
    label: axisConfig.normalizedLabel,
    shortLabel: `${axisConfig.shortLabel}×`,
    format: formatResourceRatio,
    logarithmic: true,
  };
}

export function paretoAxisDescription(
  axisKey: ParetoAxisKey,
  isAggregateView: boolean,
  row?: ParetoRow,
): string {
  if (isScoreAxis(axisKey)) {
    return `Published ${paretoAxisConfig[axisKey].label}; unchanged by evidence selection.`;
  }
  if (axisKey === "cost") {
    return isAggregateView
      ? "Cost: weighted median of benchmark/source cost ratios. 1× is the model-balanced reference median."
      : `Observed cost in dollars ${resourceUnitPhrase(row)}.`;
  }
  if (axisKey === "time") {
    return isAggregateView
      ? "Time: weighted median of benchmark/source runtime ratios. 1× is the model-balanced reference median."
      : `Observed runtime ${resourceUnitPhrase(row)}.`;
  }
  if (isAggregateView) {
    return "Tokens: weighted median of benchmark/source total-token ratios. 1× is the model-balanced reference median.";
  }
  return `Observed total token use ${resourceUnitPhrase(row)}.`;
}

export function paretoAxisMetricLabel(
  axisKey: ParetoAxisKey,
  isAggregateView: boolean,
  rows: ParetoRow[],
): string {
  const axisConfig = paretoAxisConfigFor(axisKey, isAggregateView);
  if (isAggregateView) {
    return axisConfig.label;
  }
  const row = rows.find((candidate) => positiveMetric(axisConfig.get(candidate)));
  if (row == null || axisConfig.xHigherIsBetter) return axisConfig.label;
  const unit = row.resourcePolicy?.unit === "total" ? "run" : "task";
  if (axisKey === "cost") return `Cost ($ / ${unit})`;
  if (axisKey === "time") return `Time / ${unit}`;
  return `Tokens / ${unit}`;
}

/** Native benchmark percentages and results that read as points retain their distinct tick scales. */
export function paretoScoreAxisScale(values: number[], points: boolean): AxisScale {
  return points
    ? linearAxisScale(values, { formatTick: (value) => value.toFixed(0) })
    : steppedLinearAxisScale(values, BENCHMARK_SCORE_AXIS_OPTIONS);
}

export function paretoXAxisScale(
  values: number[],
  axisKey: ParetoAxisKey,
  axisConfig: ParetoAxisConfig,
): AxisScale {
  if (isScoreAxis(axisKey)) {
    return scoreAxisScale(values, {
      formatTick: axisConfig.format,
    });
  }
  if (axisConfig.logarithmic) return logRatioAxisScale(values);
  return linearAxisScale(values, {
    formatTick: axisConfig.format,
    min: 0,
  });
}

type Reading = { label: string; value: string };

/** The two coordinates as their axes print them, then how many benchmarks a row combined from several rests on. */
export type ParetoFacts = [performance: Reading, resource: Reading, measured?: number];

export function paretoReadoutFacts(
  row: ParetoRow,
  axisConfig: ParetoAxisConfig,
  noun: string,
  performance: PerformanceMetric,
): ParetoFacts {
  const publishedScore = performance !== "benchmarks";
  const label = publishedScore
    ? `${capabilityNames[performance]} Score`
    : row.benchmarkKey === "all"
      ? "Normalized Performance"
      : isNormalizedAlone(row.benchmarkKey)
        ? `Normalized ${row.benchmarkLabel} Score`
        : `${row.benchmarkLabel} Score`;
  const value =
    publishedScore ||
    row.benchmarkKey === "all" ||
    isNormalizedAlone(row.benchmarkKey) ||
    readsAsPoints(row.baseBenchmarkKey)
      ? formatScore(row.score)
      : formatPercentScore(row.score);
  const resource = axisConfig.get(row);
  const facts: ParetoFacts = [
    { label, value },
    { label: noun, value: resource == null ? "--" : axisConfig.format(resource) },
  ];
  if (row.resourceCount != null) facts.push(row.resourceCount);
  return facts;
}

function resourceUnitPhrase(row?: ParetoRow): string {
  return row?.resourcePolicy?.unit === "total" ? "for the full run" : "per task";
}
