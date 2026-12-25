/** Pareto's rows: one model variant's result on one benchmark beside what it spent there, normalized against the whole snapshot and combined across benchmarks. `common-evidence.ts` chooses which rows a comparison may combine, and `presentation.ts` says how they read. */

import {
  ARTIFICIAL_ANALYSIS_INDEX_COMPONENT_BENCHMARK_KEYS,
  indexPolicy,
  isAggregateIndex,
  residualIndexBreadth,
} from "../../../../src/model-atlas/benchmarks/index-policy";
import { benchmarkValue } from "../../../../src/model-atlas/benchmarks/registry";
import { canonicalModelKey } from "../../../../src/model-atlas/identity/normalization";
import {
  finiteNumber,
  linearScore,
  minMaxRange,
  pearsonCorrelation,
  weightedMeanOfFinite,
} from "../../../../src/model-atlas/math-utils";
import { clampScore } from "../../../../src/model-atlas/pipeline/scores/normalization";
import { benchmarkTaskMetrics } from "../../../../src/model-atlas/pipeline/scores/resource-metrics";
import { groupBy } from "../../../../src/model-atlas/runtime";
import { modelVariantKey } from "../../../../src/model-atlas/stats/model-variants";
import {
  type ResourceRatioObservation,
  resourceRatioObservations,
  resourceRatioReferences,
  summarizeResourceRatios,
} from "../../../../src/model-atlas/stats/resource-ratios";
import type {
  BenchmarkPortfolio,
  BenchmarkResourcePolicy,
  ModelAtlasModel,
} from "../../../../src/model-atlas/stats/types";
import { benchmarkLabels, capabilityNames } from "../../shared/benchmark-display";
import { benchmarkMetricColumns } from "../../table/column-registry";
import { toPercent } from "./format";

export const PARETO_AXIS_KEYS = ["cost", "time", "tokens", "speed", "value"] as const;
export type ParetoAxisKey = (typeof PARETO_AXIS_KEYS)[number];
export const PERFORMANCE_METRICS = ["intelligence", "agentic", "benchmarks"] as const;
export type PerformanceMetric = (typeof PERFORMANCE_METRICS)[number];

export type ParetoRow = {
  benchmarkKey: string;
  baseBenchmarkKey: string;
  benchmarkLabel: string;
  weight: number;
  resourcePolicy: BenchmarkResourcePolicy | null;
  model: ModelAtlasModel;
  score: number;
  cost: number | null;
  seconds: number | null;
  totalTokens: number | null;
  resourceCount?: number;
};

export type BenchmarkOption = {
  key: string;
  label: string;
  count: number;
  detail?: string;
};

// Benchmarks charted even where no resource policy covers them, since sources measured them across most models' efforts.
const EFFORT_BENCHMARK_KEYS = new Set([
  "arc_agi_2",
  "frontier_code",
  "automation_bench",
  "cursorbench",
  "arc_agi_3",
  "terminal_bench",
  "terminal_bench_science",
]);

// The Pareto chart and the model sheet both read a snapshot's whole population against the same references, so its rows are built once per population and axis.
const referenceRowsByPopulation = new WeakMap<
  readonly ModelAtlasModel[],
  Map<ParetoAxisKey, ParetoRow[]>
>();

/** `paretoRows` for a snapshot's whole population, shared by every reader of that snapshot; `portfolio` must be the same snapshot's, and readers must not modify the rows. */
export function referenceParetoRows(
  models: ModelAtlasModel[],
  portfolio: BenchmarkPortfolio,
  axisKey: ParetoAxisKey,
): ParetoRow[] {
  let byAxis = referenceRowsByPopulation.get(models);
  if (byAxis == null) {
    byAxis = new Map();
    referenceRowsByPopulation.set(models, byAxis);
  }
  let rows = byAxis.get(axisKey);
  if (rows == null) {
    rows = paretoRows(models, portfolio, axisKey);
    byAxis.set(axisKey, rows);
  }
  return rows;
}

/** Build native quality/resource pairs for the selected axis without substituting output-only telemetry for total tokens. */
export function paretoRows(
  models: ModelAtlasModel[],
  portfolio: BenchmarkPortfolio,
  axisKey: ParetoAxisKey,
): ParetoRow[] {
  const kind = isScoreAxis(axisKey) ? "cost" : axisKey;
  const observations = resourceRatioObservations(models, portfolio, kind);
  const byModel = groupBy(observations, (observation) => observation.model);
  const keys = Object.entries(portfolio)
    .filter(
      ([key, entry]) =>
        EFFORT_BENCHMARK_KEYS.has(key) ||
        ARTIFICIAL_ANALYSIS_INDEX_COMPONENT_BENCHMARK_KEYS.has(key) ||
        isAggregateIndex(key) ||
        entry.resourcePolicy != null,
    )
    .map(([key]) => key);
  return models
    .flatMap((model) =>
      keys.flatMap((key): ParetoRow[] => {
        const policy = indexPolicy(key);
        const resourcePolicy = policy?.resources?.policy ?? portfolio[key]?.resourcePolicy ?? null;
        const measured =
          byModel.get(model)?.filter((observation) => observation.baseBenchmarkKey === key) ?? [];
        const nativeScore = benchmarkValue(model, key);
        if (measured.length === 0 && nativeScore == null) return [];
        const components =
          measured.length > 0
            ? measured
            : [{ benchmarkKey: key, quality: nativeScore!, amount: null, weight: 1 }];
        return components.map((observation): ParetoRow => {
          const sourceKey = observation.benchmarkKey;
          const resourceKey = policy?.resources?.key ?? sourceKey;
          const task = benchmarkTaskMetrics(model, resourceKey);
          const inputTokens = finiteNumber(task?.input_tokens);
          const outputTokens = finiteNumber(task?.output_tokens);
          const totalTokens =
            inputTokens != null && inputTokens >= 0 && outputTokens != null && outputTokens >= 0
              ? inputTokens + outputTokens
              : finiteNumber(task?.tokens);
          return {
            benchmarkKey: policy == null ? sourceKey : key,
            baseBenchmarkKey: key,
            // A benchmark's sources are one benchmark to the reader, so a source row keeps the benchmark's name; its key stays per source for per-source cost references.
            benchmarkLabel: `${benchmarkLabels[key] ?? key}${policy != null ? " (index)" : ""}`,
            weight: observation.weight,
            resourcePolicy,
            model,
            score: policy != null ? observation.quality : toPercent(observation.quality),
            cost: kind === "cost" ? observation.amount : finiteNumber(task?.cost),
            seconds: kind === "time" ? observation.amount : finiteNumber(task?.seconds),
            totalTokens: kind === "tokens" ? observation.amount : totalTokens,
          };
        });
      }),
    )
    .sort((left, right) => right.score - left.score);
}

/** Aggregate each paired variant basket; quality keeps a mean while resource amounts use source-weighted medians. */
export function aggregateParetoRows(rows: ParetoRow[]): ParetoRow[] {
  return [...groupBy(rows, (row) => modelVariantKey(row.model)).values()]
    .map((modelRows): ParetoRow => {
      const first = modelRows[0]!;
      return {
        benchmarkKey: "all",
        baseBenchmarkKey: "all",
        benchmarkLabel: "Normalized performance",
        weight: 1,
        resourcePolicy: null,
        model: first.model,
        score: meanMetric(modelRows, (row) => row.score)!,
        cost: medianMetric(modelRows, (row) => row.cost),
        seconds: medianMetric(modelRows, (row) => row.seconds),
        totalTokens: medianMetric(modelRows, (row) => row.totalTokens),
        resourceCount: new Set(modelRows.map((row) => row.baseBenchmarkKey)).size,
      };
    })
    .sort((left, right) => right.score - left.score);
}

/** One benchmark in its native units: each model variant's source rows become one, quality a source-weighted mean and each resource a source-weighted median, as the aggregate combines them. */
export function mergedBenchmarkSourceRows(rows: ParetoRow[]): ParetoRow[] {
  return [...groupBy(rows, (row) => modelVariantKey(row.model)).values()].map(
    (sources): ParetoRow => {
      const first = sources[0]!;
      if (sources.length === 1) return { ...first, benchmarkKey: first.baseBenchmarkKey };
      return {
        ...first,
        benchmarkKey: first.baseBenchmarkKey,
        weight: sources.reduce((sum, row) => sum + row.weight, 0),
        score: meanMetric(sources, (row) => row.score)!,
        cost: medianMetric(sources, (row) => row.cost),
        seconds: medianMetric(sources, (row) => row.seconds),
        totalTokens: medianMetric(sources, (row) => row.totalTokens),
      };
    },
  );
}

/** Fixed full-population source medians define resource ratios; quality keeps its min–max reference. */
export function normalizedParetoRows(rows: ParetoRow[], referenceRows: ParetoRow[]): ParetoRow[] {
  const references = (get: (row: ParetoRow) => number | null) =>
    resourceRatioReferences(metricObservations(referenceRows, get));
  const costReferences = references((row) => row.cost);
  const tokenReferences = references((row) => row.totalTokens);
  const timeReferences = references((row) => row.seconds);
  const ratio = (value: number | null, reference: number | undefined) =>
    value != null && reference != null && reference > 0 ? value / reference : null;
  return normalizedParetoScoreRows(rows, referenceRows).map((row) => ({
    ...row,
    cost: ratio(row.cost, costReferences.get(row.benchmarkKey)),
    seconds: ratio(row.seconds, timeReferences.get(row.benchmarkKey)),
    totalTokens: ratio(row.totalTokens, tokenReferences.get(row.benchmarkKey)),
  }));
}

/** Normalize benchmark-native quality values onto the shared 0-100 chart scale without changing resource measurements. */
export function normalizedParetoScoreRows(
  rows: ParetoRow[],
  referenceRows: ParetoRow[],
): ParetoRow[] {
  const rangesByBenchmark = new Map(
    [...groupBy(referenceRows, (row) => row.benchmarkKey)].map(([key, benchmarkRows]) => [
      key,
      minMaxRange(benchmarkRows.map((row) => row.score)),
    ]),
  );
  return rows.flatMap((row) => {
    const normalizedScore = linearScore(rangesByBenchmark.get(row.benchmarkKey) ?? null, row.score);
    return normalizedScore == null ? [] : [{ ...row, score: clampScore(normalizedScore) }];
  });
}

/** Whether a benchmark charted alone takes the normalized chart scale instead of its native units, as ALE-Bench does. */
export function isNormalizedAlone(benchmarkKey: string | undefined): boolean {
  return benchmarkKey === "ale_bench";
}

const BENCHMARK_FORMATS = new Map<string, string>(
  benchmarkMetricColumns.map((column) => [column.benchmark, column.format]),
);

/** Whether a benchmark's results read as points on their own scale rather than as percentages: every aggregate index, and each benchmark the leaderboard prints as a number, a rating, or an amount. */
export function readsAsPoints(benchmarkKey: string | undefined): boolean {
  if (benchmarkKey == null) return false;
  const format = BENCHMARK_FORMATS.get(benchmarkKey);
  return isAggregateIndex(benchmarkKey) || (format != null && format !== "percent");
}

/** One option per benchmark whatever its sources, counting the model variants any source measured. */
export function paretoBenchmarkOptions(rows: ParetoRow[]): BenchmarkOption[] {
  const options = [...groupBy(rows, (row) => row.baseBenchmarkKey)].map(
    ([key, benchmarkRows]): BenchmarkOption => ({
      key,
      label: benchmarkRows[0]!.benchmarkLabel,
      count: new Set(benchmarkRows.map((row) => modelVariantKey(row.model))).size,
    }),
  );
  return options.sort(
    (left, right) =>
      left.label.localeCompare(right.label, undefined, { numeric: true }) ||
      right.count - left.count,
  );
}

export function benchmarkCorrelations(benchmarkRows: ParetoRow[]): Map<string, number | null> {
  const correlations = new Map<string, number | null>();
  for (const [benchmarkKey, rows] of groupBy(benchmarkRows, (row) => row.baseBenchmarkKey)) {
    correlations.set(benchmarkKey, benchmarkCorrelation(rows));
  }
  return correlations;
}

/** Whether an axis plots a published resource score rather than a measured resource. */
export function isScoreAxis(axisKey: ParetoAxisKey): axisKey is "speed" | "value" {
  return axisKey === "speed" || axisKey === "value";
}

export function paretoAxisValue(row: ParetoRow, key: ParetoAxisKey): number | null {
  switch (key) {
    case "cost":
      return row.cost;
    case "time":
      return row.seconds;
    case "tokens":
      return row.totalTokens;
    case "speed":
      return finiteNumber(row.model.scores?.speed_score);
    case "value":
      return finiteNumber(row.model.scores?.value_score);
  }
}

/** Keep model-wide Y scores intact; measured X values still require selected resource evidence. */
export function performanceComparisonRows(
  models: ModelAtlasModel[],
  evidenceRows: ParetoRow[],
  performance: PerformanceMetric,
  axisKey: ParetoAxisKey,
): ParetoRow[] {
  if (performance === "benchmarks") return evidenceRows;
  const sourceRows = isScoreAxis(axisKey)
    ? models.map(
        (model): ParetoRow => ({
          benchmarkKey: performance,
          baseBenchmarkKey: performance,
          benchmarkLabel: capabilityNames[performance],
          weight: 1,
          resourcePolicy: null,
          model,
          score: 0,
          cost: null,
          seconds: null,
          totalTokens: null,
        }),
      )
    : evidenceRows;
  return sourceRows.flatMap((row) => {
    const score = finiteNumber(
      row.model.scores?.[performance === "intelligence" ? "intelligence_score" : "agentic_score"],
    );
    return score == null ? [] : [{ ...row, score }];
  });
}

/** Resource amounts use every active measured source independently of the selected published performance score. */
export function automaticResourceKeys(rows: ParetoRow[], axisKey: ParetoAxisKey): string[] {
  if (isScoreAxis(axisKey)) return [];
  const metric = (row: ParetoRow) => paretoAxisValue(row, axisKey);
  return [
    ...new Set(
      rows.filter((row) => positiveMetric(metric(row))).map((row) => row.baseBenchmarkKey),
    ),
  ];
}

/** Each family's highest-scoring row, by `canonicalModelKey`, the first of equal ones, in the order the families first appear. */
export function strongestRowByFamily(rows: readonly ParetoRow[]): Map<string, ParetoRow> {
  const strongest = new Map<string, ParetoRow>();
  for (const row of rows) {
    const family = canonicalModelKey(row.model);
    const held = strongest.get(family);
    if (held == null || row.score > held.score) strongest.set(family, row);
  }
  return strongest;
}

export function positiveMetric(value: number | null, allowZero = false): value is number {
  return value != null && Number.isFinite(value) && (allowZero ? value >= 0 : value > 0);
}

/** Retain the source/index weights while resisting resource outliers in the aggregate coordinate. */
function medianMetric(rows: ParetoRow[], get: (row: ParetoRow) => number | null): number | null {
  const measured = metricObservations(rows, get);
  return summarizeResourceRatios(measured, new Map(measured.map((row) => [row.benchmarkKey, 1])))
    .ratio;
}

function metricObservations(
  rows: ParetoRow[],
  get: (row: ParetoRow) => number | null,
): ResourceRatioObservation[] {
  return rows.flatMap((row) => {
    const amount = get(row);
    return positiveMetric(amount)
      ? [
          {
            model: row.model,
            benchmarkKey: row.benchmarkKey,
            baseBenchmarkKey: row.baseBenchmarkKey,
            quality: row.score,
            amount,
            weight: row.weight,
          },
        ]
      : [];
  });
}

function meanMetric(rows: ParetoRow[], get: (row: ParetoRow) => number | null): number | null {
  const measured = rows.filter((row) => finiteNumber(get(row)) != null);
  const includedKeys = [...new Set(measured.map((row) => row.baseBenchmarkKey))];
  return weightedMeanOfFinite(
    measured.map((row) => ({
      value: get(row),
      weight: row.weight * residualIndexBreadth(row.baseBenchmarkKey, includedKeys),
    })),
  );
}

function benchmarkCorrelation(rows: ParetoRow[]): number | null {
  const points = rows.flatMap((row) => {
    const intelligenceScore = finiteNumber(row.model.scores?.intelligence_score);
    return intelligenceScore == null ? [] : [{ x: row.score, y: intelligenceScore }];
  });
  if (points.length < 3) return null;
  return pearsonCorrelation(
    points.map((point) => point.x),
    points.map((point) => point.y),
  );
}
