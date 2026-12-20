/** The data of the charts that read the leaderboard model by model or variant by variant, such as Spectra, Duels, and Effort: the dashboard's filtered models and reasoning variants reduced to what they draw, their results and resource ratios as the leaderboard prints them, each benchmark's model-assigned shares across the domains it is labelled with, its range across the whole leaderboard, and the card its leaderboard header opens, and the find field's search over those rows. */

import {
  BENCHMARK_DOMAINS,
  type BenchmarkDomain,
  benchmarkDomainShares,
} from "../../../src/model-atlas/benchmarks/catalog";
import type { BenchmarkGroup } from "../../../src/model-atlas/benchmarks/factory";
import { BASELINE_BENCHMARKS } from "../../../src/model-atlas/benchmarks/registry";
import { reasoningEffortRank } from "../../../src/model-atlas/identity/normalization";
import { type MinMaxRange, minMaxRange } from "../../../src/model-atlas/math-utils";
import type { ResourceRatioKind } from "../../../src/model-atlas/stats/resource-ratios";
import type { ModelAtlasModel, ModelAtlasPayload } from "../../../src/model-atlas/stats/types";
import { benchmarkLabels, compareBenchmarkDisplayKeys } from "../shared/benchmark-display";
import { shortLabel } from "../shared/model-display";
import type { ModelSuggestionRow } from "../shared/ModelSuggestions";
import { providerLogo } from "../shared/provider-theme";
import type { SearchDocument } from "../shared/search";
import {
  type BenchmarkMetricColumn,
  benchmarkMetricColumns,
  isAmountColumn,
} from "../table/column-registry";
import { displayedNumber, formatDashboardMetric } from "../table/format";
import {
  benchmarkDisplayValue,
  benchmarkMeterValue,
  leaderboardRows,
  type TableRow,
} from "../table/leaderboard-rows";
import { columnCard, type DashboardColumnTooltip } from "../table/tooltips";

type ChartModel = {
  /** One reasoning variant: its family's id and its effort. */
  key: string;
  family: string;
  name: string;
  provider: string;
  effort: string | null;
  intelligence: number;
  agentic: number;
};

/** One reasoning variant with its Cost×, Time×, and Tokens× as the leaderboard shows them: its resource use against the benchmark medians, null where unmeasured. */
export type ChartVariant = ChartModel & { ratios: Record<ResourceRatioKind, number | null> };

/** One leaderboard row per model, with each benchmark result as the leaderboard prints it, so two models' results differ as the model sheet's Compare shows; a result reported as an amount is its 0–100 position instead. */
export type ChartRow = ChartModel & { benchmarks: Record<string, number> };

export type ChartBenchmark = {
  key: string;
  label: string;
  /** The table column's short name, which a weights map's tile carries. */
  columnLabel: string;
  group: BenchmarkGroup;
  /** Model-assigned share of each domain the benchmark is labelled with, from 0 to 1, summing to 1; a domain it is not labelled with is absent. */
  shares: Partial<Record<BenchmarkDomain, number>>;
  /** Whether the benchmark feeds the Intelligence score. */
  intelligence: boolean;
  /** The results' range across every leaderboard row, whatever the filters, which a result's place is measured on; null where they hold fewer than two distinct results. */
  range: MinMaxRange | null;
};

export type ChartDomain = { key: BenchmarkDomain; name: string; definition: string };

export type ChartData = {
  variants: ChartVariant[];
  rows: ChartRow[];
  /** Scored and baseline benchmarks that carry label shares, composite indexes left out. */
  benchmarks: ChartBenchmark[];
  /** Domains holding a share of at least one benchmark, the one with the most share summed across benchmarks first. */
  domains: ChartDomain[];
  /** The card the leaderboard's header opens for one of `benchmarks`, by its key, with its coverage and field taken over the filtered models. */
  benchmarkCard: (key: string) => DashboardColumnTooltip | undefined;
};

const NO_RATIOS = { cost: null, time: null, tokens: null };

/** Prepare results and ranges from the whole leaderboard once, then project each filtered set of best-effort rows and variants against them. */
export function prepareChartData(payload: ModelAtlasPayload) {
  const { intelligence_benchmark_keys } = payload.metadata.scoring;
  const baseline = new Set<string>(BASELINE_BENCHMARKS);
  const columns = new Map<string, BenchmarkMetricColumn>(
    benchmarkMetricColumns.map((column) => [column.benchmark, column]),
  );
  const charted = [
    ...new Set([...payload.metadata.scoring.selected_benchmark_keys, ...BASELINE_BENCHMARKS]),
  ]
    .sort(compareBenchmarkDisplayKeys)
    .flatMap((key) => {
      // Composite indexes carry no domain shares, so these charts leave them out, as they do a benchmark the leaderboard has no column for.
      const percents = Object.entries(benchmarkDomainShares(key) ?? {});
      const column = columns.get(key);
      if (percents.length === 0 || column == null) return [];
      return [{ key, column, percents }];
    });
  // The leaderboard's rows hold every model whatever the filters, with variants collapsed as these charts show them.
  const results = new Map(
    leaderboardRows(payload, false).map((row) => [
      familyOf(row.model),
      Object.fromEntries(
        charted.flatMap(({ key, column }) => {
          const value = chartedResult(row, column);
          return value == null ? [] : [[key, value]];
        }),
      ),
    ]),
  );
  const benchmarks = charted.map(({ key, column, percents }): ChartBenchmark => {
    const range = minMaxRange([...results.values()].map((row) => row[key] ?? null));
    return {
      key,
      label: benchmarkLabels[key] ?? key,
      columnLabel: column.label,
      // The scored keys are the frontier benchmarks once the indexes, which carry no shares, are gone.
      group: baseline.has(key) ? "baseline" : "frontier",
      shares: Object.fromEntries(percents.map(([domain, percent]) => [domain, percent / 100])),
      intelligence: intelligence_benchmark_keys.includes(key),
      range: range != null && range.max > range.min ? range : null,
    };
  });
  const held = (domain: BenchmarkDomain) =>
    benchmarks.reduce((sum, benchmark) => sum + (benchmark.shares[domain] ?? 0), 0);
  const domains = BENCHMARK_DOMAINS.filter((domain) => held(domain.key) > 0)
    .sort((a, b) => held(b.key) - held(a.key))
    .map(({ key, name, definition }) => ({ key, name, definition }));
  // The leaderboard's variant rows carry every variant's ratios, measured across the whole snapshot.
  const ratios = new Map(
    leaderboardRows(payload, true).map(({ model, resourceRatios }) => [
      variantKey(model),
      {
        cost: resourceRatios.cost.ratio,
        time: resourceRatios.time.ratio,
        tokens: resourceRatios.tokens.ratio,
      },
    ]),
  );
  return (
    models: readonly ModelAtlasModel[],
    variantModels: readonly ModelAtlasModel[],
  ): ChartData => ({
    // While a new snapshot's filtered variants catch up with it, a variant it dropped has no ratios.
    variants: variantModels
      .map(
        (model): ChartVariant => ({
          ...chartModel(model),
          ratios: ratios.get(variantKey(model)) ?? NO_RATIOS,
        }),
      )
      .sort(
        (a, b) =>
          a.family.localeCompare(b.family) ||
          reasoningEffortRank(a.effort) - reasoningEffortRank(b.effort),
      ),
    // While a new snapshot's filtered models catch up with it, a model it dropped has no results.
    rows: models.map(
      (model): ChartRow => ({
        ...chartModel(model),
        benchmarks: results.get(familyOf(model)) ?? {},
      }),
    ),
    benchmarks,
    domains,
    benchmarkCard: (key) => {
      const column = columns.get(key);
      return column == null ? undefined : columnCard(column.key, payload, models);
    },
  });
}

// A result as its leaderboard cell prints it, a percent in points and every result to the cell's decimal, so equal-looking results are level and a gap is the one Compare shows. An amount becomes its 0–100 position, or a gap of thousands of dollars would dwarf every gap in points.
function chartedResult(row: TableRow, column: BenchmarkMetricColumn): number | null {
  if (isAmountColumn(column)) {
    const position = benchmarkMeterValue(row, column);
    return position == null ? null : Number(position.toFixed(1));
  }
  const value = benchmarkDisplayValue(row, column);
  return typeof value === "number" && Number.isFinite(value)
    ? displayedNumber(formatDashboardMetric(value, column))
    : null;
}

function chartModel(model: ModelAtlasModel): ChartModel {
  return {
    key: variantKey(model),
    family: familyOf(model),
    name: shortLabel({ ...model, reasoning_effort: null }),
    provider: model.provider ?? "",
    effort: model.reasoning_effort,
    intelligence: model.scores.intelligence_score,
    agentic: model.scores.agentic_score,
  };
}

function familyOf(model: ModelAtlasModel): string {
  return model.id ?? model.name ?? "";
}

function variantKey(model: ModelAtlasModel): string {
  return `${familyOf(model)}::${model.reasoning_effort ?? ""}`;
}

// A ranked chart shows this many of the strongest models at every width; the find field brings in any others.
export const TOP_MODELS = 10;

/** The first `TOP_MODELS` of `ranked`, and those after them that `isFound` names, each in `ranked`'s order. */
export function topAndFound<T>(
  ranked: readonly T[],
  isFound: (model: T) => boolean,
): { top: T[]; found: T[] } {
  return { top: ranked.slice(0, TOP_MODELS), found: ranked.slice(TOP_MODELS).filter(isFound) };
}

/** The rows a find field searches, by name, model id, and lab. */
export function findDocuments(rows: readonly ChartRow[]): SearchDocument<ChartRow>[] {
  return rows.map((row) => ({ value: row, primary: [row.name, row.family, row.provider] }));
}

export function findSuggestion(row: ChartRow): ModelSuggestionRow {
  return {
    key: row.key,
    name: row.name,
    provider: row.provider,
    logo: providerLogo(row.provider),
    intelligence: row.intelligence,
  };
}

/** A row's published model id, which a find pill naming it keeps in the URL. */
export function findId(row: ChartRow): string {
  return row.family;
}

// The find field searches only the rows the dashboard's filters admit.
export const NOTHING_FOUND = "No model matches the dashboard's filters.";
