/** What a table column measures, read row by row: the text its cell prints, the amount behind it, and the scale those amounts stand on. The table's lit edge and the Bars view draw the same column by it. */

import type { ReactNode } from "react";

import type { BenchmarkDomain, BenchmarkKey } from "../../../src/model-atlas/benchmarks/catalog";
import { primaryDomain } from "../../shared/DomainShares";
import { formatContext, formatScore } from "../shared/format";
import { formatResourceRatio } from "../shared/resource-ratio";
import {
  allMetricColumns,
  columnBenchmark,
  type DashboardMetricColumn,
  isAmountColumn,
  type SortKey,
  type TableColumnKey,
  type TaskMetricColumn,
} from "./column-registry";
import { resourceRatioColumns, scoreMetricColumns } from "./Columns";
import { formatDashboardMetric } from "./format";
import {
  benchmarkCellResult,
  contextWindowValue,
  shownAmount,
  type TableRow,
} from "./leaderboard-rows";
import { sorters } from "./sort";

/** What a column reads from a row: the text its table cell prints, the amount it shows, and whether scoring estimated it. */
export type Reading = { text: string; amount: number; estimated: boolean };

export type MeasuredColumn = {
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

const metricColumnsByKey = new Map<TableColumnKey, DashboardMetricColumn>(
  allMetricColumns.map((column) => [column.key, column]),
);

/** How a column is measured; null for a column without a score, result, or amount to rank, such as the model's name, its release, its open weights, or a community index's places. */
export function measuredColumn(key: TableColumnKey): MeasuredColumn | null {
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
      domain: primaryDomain(column.benchmark)?.domain ?? null,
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
    domain: benchmark == null ? null : (primaryDomain(benchmark)?.domain ?? null),
    lowestFirst,
    read: (row) => {
      const shown = shownAmount(row.model, column);
      return shown == null ? null : amountReading(shown.value, shown.estimated, format);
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
export function axisPlace(amount: number, column: MeasuredColumn): number {
  return column.scale === "linear" ? amount : Math.log10(amount);
}

/**
 * The axis a panel's rows share over their `places`, cut from just below the lowest to the highest so close readings pull apart, with at most `most` gridlines labelled in the column's units.
 * A score's or a result's runs in round steps of about a quarter of the readings' spread, from the step at or below a quarter-step under the lowest, never below zero for results that are not, to the step at or above the highest, every other step dropped while there are too many.
 * An amount's runs on log places from the 1, 2, or 5 times a power of ten below its lowest to the one at or above its highest, labelled at each such value, or at powers of ten alone where those are too many; an amount of zero has no log place and sits at the axis start.
 * A clock's amounts run the same way in seconds below 10 seconds and in hours from an hour up, and between them take 10, 20, and 30 seconds and 1, 2, 5, 10, 20, and 30 minutes, or 10 seconds, 1 and 10 minutes where those are too many.
 */
export function axisScale(places: readonly number[], column: MeasuredColumn, most: number) {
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
