/** Select the automatic Bars lineup and rank each column's readings, including marked estimates, before the view lays out its panels. */

import type { ReactNode } from "react";

import type { BenchmarkDomain, BenchmarkKey } from "../../../src/model-atlas/benchmarks/catalog";
import { groupBy } from "../../../src/model-atlas/runtime";
import { modelVariantKey } from "../../../src/model-atlas/stats/model-variants";
import { domainShares } from "../../shared/DomainShares";
import { formatResourceRatio } from "../../shared/resource-ratio-display";
import { modelLinkName } from "../url-state";
import {
  allMetricColumns,
  benchmarkColumnKeys,
  columnBenchmark,
  type DashboardMetricColumn,
  isAmountColumn,
  type SortKey,
  type TableColumnKey,
  type TableColumnRun,
  tableColumnRuns,
  type TaskMetricColumn,
} from "./column-registry";
import { resourceRatioColumns, scoreMetricColumns } from "./Columns";
import { formatContext, formatDashboardMetric, formatScore } from "./format";
import {
  benchmarkCellResult,
  contextWindowValue,
  dashboardMetricValue,
  estimatedMetricValue,
  type TableRow,
} from "./leaderboard-rows";
import { sortedRows, sorters } from "./sort";

// A lab is in the lineup when its best-measured model has results on at least this share of what the best-measured model of any lab has: sources benchmark broadly the labs people follow.
const NOTABLE_LAB_COVERAGE = 1 / 3;
// A lab's current series is what it released within this many days of its newest model; a longer window brings back the cheaper lines a new generation replaced, such as Gemini 3.8 Flash beside Gemini 4.
const CURRENT_SERIES_DAYS = 75;
const DAY_MS = 86_400_000;

/** What a panel reads from a row: the text its table cell prints, the amount it shows, and whether scoring estimated it. */
type Reading = { text: string; amount: number; estimated: boolean };
export type BarColumn = {
  key: SortKey;
  label: string;
  /** The score's mark, which a score column's panel carries as the table header does. */
  icon: ReactNode | null;
  domain: BenchmarkDomain | null;
  lowestFirst: boolean;
  read: (row: TableRow) => Reading | null;
  format: (value: number) => string;
  /** The amount a column measures against, drawn as a stronger gridline: 1× of a relative ratio, the benchmark median's spend; null for a column without one. */
  reference: number | null;
  /** How its axis places amounts: on a score's or a benchmark result's own linear scale, which the table's meter only rescales to the population's range; on a log scale, as the table's ratio bars draw one, so a panel spanning a hundredfold spreads evenly; or on a log scale with the clock's round values, for seconds shown in minutes and hours. */
  scale: "linear" | "log" | "clock";
  /** The benchmark a column reads and what of it, its score or a resource per task, so a benchmark's columns share one panel; null outside the benchmarks and indexes. */
  of: { benchmark: BenchmarkKey; measure: "score" | TaskMetricColumn["metric"] } | null;
};
export type RankedBar = { key: string; row: TableRow; reading: Reading };
/** `ranked` holds selected and located efforts with a reading, best first; `total` counts all efforts with one. */
export type BarPanelData = {
  column: BarColumn;
  ranked: RankedBar[];
  total: number;
};
type PanelGroup = { key: TableColumnRun["group"]; panels: BarPanelData[] };

const metricColumnsByKey = new Map<TableColumnKey, DashboardMetricColumn>(
  allMetricColumns.map((column) => [column.key, column]),
);

/** A selected model brings every displayed effort, but a search hit adds only the located effort. */
export function buildBarPanels(
  rows: readonly TableRow[],
  columnKeys: readonly TableColumnKey[],
  selectedModelIds: ReadonlySet<string>,
  located: readonly TableRow[],
) {
  const shownVariants = new Set<string>();
  for (const { model } of rows) {
    const id = modelLinkName(model);
    if (id != null && selectedModelIds.has(id)) shownVariants.add(modelVariantKey(model));
  }
  for (const { model } of located) shownVariants.add(modelVariantKey(model));
  // A benchmark brings every measure it reports, whatever columns the table shows, so its panel's tabs are whole; the shown columns pick the tab it opens on.
  const keys = columnKeys.flatMap((key) => {
    const benchmark = columnBenchmark(key);
    return benchmark == null ? [key] : benchmarkColumnKeys(benchmark);
  });
  const panels = rankColumns(rows, [...new Set(keys)], shownVariants);
  return { groups: panelGroups(panels), shownVariants };
}

/**
 * Within each notable lab's current series, drop a model if a sibling at least as new beats it on Intelligence at the same price or less.
 * Undated models belong to no series; an unpriced model yields to an equally recent or newer, stronger sibling with a price.
 */
export function lineupModelIds(rows: readonly TableRow[]): ReadonlySet<string> {
  const measured = (row: TableRow) =>
    Object.values(row.model.benchmarks ?? {}).filter((value) => value != null).length;
  const released = (row: TableRow) => Date.parse(row.model.release_date ?? "");
  const price = (row: TableRow) => row.model.cost?.blended_price ?? null;
  const intelligence = (row: TableRow) => row.model.scores.intelligence_score;
  const notable = Math.max(...rows.map(measured)) * NOTABLE_LAB_COVERAGE;
  const labs = groupBy(
    rows.filter((row) => !Number.isNaN(released(row))),
    (row) => row.model.provider,
  );
  const keys = new Set<string>();
  for (const lab of labs.values()) {
    if (Math.max(...lab.map(measured)) < notable) continue;
    const newest = Math.max(...lab.map(released));
    const current = lab.filter((row) => newest - released(row) <= CURRENT_SERIES_DAYS * DAY_MS);
    for (const row of current) {
      const superseded = current.some((other) => {
        const otherPrice = price(other);
        const ownPrice = price(row);
        return (
          released(other) >= released(row) &&
          intelligence(other) > intelligence(row) &&
          otherPrice != null &&
          (ownPrice == null || otherPrice <= ownPrice)
        );
      });
      if (!superseded) keys.add(modelVariantKey(row.model));
    }
  }
  return new Set(
    rows
      .filter((row) => keys.has(modelVariantKey(row.model)))
      .flatMap((row) => modelLinkName(row.model) ?? []),
  );
}

/** Rank before filtering so the panel counts every row with a reading, but omit a panel with no visible readings. */
function rankColumns(
  rows: readonly TableRow[],
  columnKeys: readonly TableColumnKey[],
  shownVariants: ReadonlySet<string>,
): BarPanelData[] {
  return columnKeys.flatMap((key) => {
    const column = barColumn(key);
    if (column == null) return [];
    const readings = sortedRows(rows, {
      key: column.key,
      direction: sorters[column.key].direction,
    }).flatMap((row) => {
      const reading = column.read(row);
      return reading == null ? [] : [{ key: modelVariantKey(row.model), row, reading }];
    });
    const ranked = readings.filter(({ key }) => shownVariants.has(key));
    return ranked.length === 0 ? [] : [{ column, ranked, total: readings.length }];
  });
}

/** The panels split by the table's column groups, which the view shows one at a time. */
function panelGroups(panels: readonly BarPanelData[]): PanelGroup[] {
  const runs = tableColumnRuns(panels.map(({ column }) => column.key));
  return runs.map((run, index) => ({
    key: run.group,
    panels: panels.slice(run.first, runs[index + 1]?.first ?? panels.length),
  }));
}

/** How a panel reads a column; none for a column without a score, result, or amount to rank, such as the model's name, its release, its open weights, or a community index's places. */
export function barColumn(key: TableColumnKey): BarColumn | null {
  if (key === "evidenceSupport" || key === "change") return null;
  const lowestFirst = sorters[key].direction === "ascending";
  const score = scoreMetricColumns.find((candidate) => candidate.key === key);
  if (score != null) {
    return {
      key: score.key,
      label: score.name,
      icon: score.icon,
      domain: null,
      lowestFirst,
      read: (row) => {
        const value = score.score(row.model);
        return value == null ? null : { text: formatScore(value), amount: value, estimated: false };
      },
      format: formatScore,
      reference: null,
      scale: "linear",
      of: null,
    };
  }
  const ratio = resourceRatioColumns.find((candidate) => candidate.key === key);
  if (ratio != null) {
    return {
      key: ratio.key,
      label: ratio.name,
      icon: null,
      domain: null,
      lowestFirst,
      read: (row) =>
        amountReading(row.resourceRatios[ratio.kind].ratio, false, formatResourceRatio),
      format: formatResourceRatio,
      reference: 1,
      scale: "log",
      of: null,
    };
  }
  if (key === "context") {
    return {
      key,
      label: "Context",
      icon: null,
      domain: null,
      lowestFirst,
      read: (row) => amountReading(contextWindowValue(row.model), false, formatContext),
      format: formatContext,
      reference: null,
      scale: "log",
      of: null,
    };
  }
  const column = metricColumnsByKey.get(key);
  if (column == null) return null;
  if ("benchmark" in column) {
    return {
      key: column.key,
      label: column.label,
      icon: null,
      domain: domainShares(column.benchmark)[0]?.domain ?? null,
      lowestFirst,
      read: (row) => {
        const result = benchmarkCellResult(row, column);
        return result == null
          ? null
          : {
              text: formatDashboardMetric(result.value, column),
              amount: result.value,
              estimated: result.estimated,
            };
      },
      format: (value) => formatDashboardMetric(value, column),
      reference: null,
      scale: "linear",
      of: { benchmark: column.benchmark, measure: "score" },
    };
  }
  if (!isAmountColumn(column)) return null;
  const format = (value: number) => formatDashboardMetric(value, column);
  const benchmark = columnBenchmark(column.key);
  return {
    key: column.key,
    label: column.label,
    icon: null,
    domain: benchmark == null ? null : (domainShares(benchmark)[0]?.domain ?? null),
    lowestFirst,
    read: (row) => {
      const measured = dashboardMetricValue(row.model, column);
      const amount =
        typeof measured === "number" ? measured : estimatedMetricValue(row.model, column);
      return amountReading(amount, typeof measured !== "number", format);
    },
    format,
    reference: null,
    scale:
      "source" in column && column.metric === "seconds" && column.format === "duration"
        ? "clock"
        : "log",
    of:
      benchmark != null && "benchmarkGroup" in column
        ? { benchmark, measure: column.metric }
        : null,
  };
}

function amountReading(
  amount: number | null | undefined,
  estimated: boolean,
  format: (value: number) => string,
): Reading | null {
  return amount == null || !Number.isFinite(amount)
    ? null
    : { text: format(amount), amount, estimated };
}

/** Where an amount falls on its column's axis: the amount itself on a linear scale, its log on any other. */
export function axisPlace(amount: number, column: BarColumn): number {
  return column.scale === "linear" ? amount : Math.log10(amount);
}

/**
 * The axis a panel's rows share over their `places`, cut from just below the lowest to the highest so close readings pull apart, with at most `most` gridlines labelled in the column's units.
 * A score's or a result's runs in round steps of about a quarter of the readings' spread, from the step at or below a quarter-step under the lowest, never below zero for results that are not, to the step at or above the highest, every other step dropped while there are too many.
 * An amount's runs on log places from the 1, 2, or 5 times a power of ten below its lowest to the one at or above its highest, labelled at each such value, or at powers of ten alone where those are too many; an amount of zero has no log place and sits at the axis start.
 * A clock's amounts take the clock's round values instead: 10, 20, and 30 seconds, 1, 2, 5, 10, 20, and 30 minutes, then 1, 2, or 5 times a power of ten hours, or 10 seconds, 1 and 10 minutes, and powers of ten hours where those are too many.
 */
export function axisScale(places: readonly number[], column: BarColumn, most: number) {
  const finite = places.filter(Number.isFinite);
  const low = Math.min(...finite);
  const high = Math.max(...finite);
  const axis = (floor: number, ceiling: number, ticks: { place: number; value: number }[]) => ({
    lift: (place: number) => Math.max(0, (place - floor) / (ceiling - floor)),
    // A gridline falls on a round value, so zero decimals before its unit, and zero minutes after its hours, say nothing: "40.0%" → "40%", "$1.00" → "$1", "2h 0m" → "2h".
    ticks: ticks.map(({ place, value }) => ({
      place,
      label: column
        .format(value)
        .replace(/\.0+(?=\D*$)/, "")
        .replace(/ 0m$/, ""),
    })),
  });
  if (column.scale !== "linear") {
    // `factors` times each power of ten of `unit`, from a decade below the readings to one above.
    const rounds = (factors: readonly number[], unit = 1) =>
      Array.from(
        { length: Math.ceil(high) - Math.floor(low) + 3 },
        (_, index) => unit * 10 ** (Math.floor(low - Math.log10(unit)) - 1 + index),
      ).flatMap((power) => factors.map((factor) => factor * power));
    const values = (factors: readonly number[], underHour: readonly number[]) =>
      (column.scale === "clock"
        ? [
            ...rounds(factors).filter((value) => value < 10),
            ...underHour,
            ...rounds(factors, 3600).filter((value) => value >= 3600),
          ]
        : rounds(factors)
      ).map((value) => ({ place: Math.log10(value), value }));
    const nice = values([1, 2, 5], [10, 20, 30, 60, 120, 300, 600, 1200, 1800]);
    const floor = Math.max(
      ...nice.filter(({ place }) => place < low - 1e-9).map(({ place }) => place),
    );
    const ceiling = Math.min(
      ...nice.filter(({ place }) => place >= high - 1e-9).map(({ place }) => place),
    );
    const within = (ticks: typeof nice) =>
      ticks.filter(({ place }) => place >= floor - 1e-9 && place <= ceiling + 1e-9);
    const ticks = within(nice).length <= most ? within(nice) : within(values([1], [10, 60, 600]));
    return axis(floor, ceiling, ticks);
  }
  let step = roundStep((high - low || Math.abs(high) || 1) / 4);
  const floor = Math.max(Math.min(low, 0), Math.floor((low - step / 4) / step) * step);
  const ceiling = Math.ceil(high / step) * step;
  while ((ceiling - floor) / step + 1 > most && (ceiling - floor) / step >= 2) step *= 2;
  const ticks = Array.from(
    { length: Math.floor((ceiling - floor) / step + 1e-9) + 1 },
    (_, index) => ({
      place: floor + index * step,
      value: floor + index * step,
    }),
  );
  return axis(floor, ceiling, ticks);
}

/** The smallest of 1, 2, 2.5, and 5 times a power of ten that is at least `least`. */
function roundStep(least: number): number {
  const power = 10 ** Math.floor(Math.log10(least));
  return [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((step) => step >= least)!;
}
