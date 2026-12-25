/** Prints a metric by the table column it belongs to, wherever the dashboard shows it: a missing or non-finite value reads "-", and a benchmark's gaps and errors read in its source's units. Formats that need no column are in `shared/format.ts`. */

import { formatCompactNumber, formatCost } from "../shared/format";
import type {
  BenchmarkMetricColumn,
  DashboardMetricColumn,
  TaskMetricColumn,
} from "./column-registry";

type BenchmarkFormat = BenchmarkMetricColumn["format"];

const formatSeconds = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value)
    ? `${value.toFixed(value < 10 ? 1 : 0)}s`
    : "-";

const formatDuration = (value: number | null | undefined) => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "-";
  }
  if (value < 60) {
    return formatSeconds(value);
  }
  const totalMinutes = Math.round(value / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
};

function formatTaskMetric(value: number | null | undefined, column: TaskMetricColumn) {
  if (column.metric === "cost") {
    return typeof value === "number" && Number.isFinite(value) && Math.abs(value) >= 1_000
      ? `$${formatCompactNumber(value)}`
      : formatCost(value);
  }
  if (column.metric === "seconds") {
    if (column.format === "duration") {
      return formatDuration(value);
    }
    return formatSeconds(value);
  }
  return formatCompactNumber(value);
}

/** A result as its cell shows it: a percent arrives as a fraction of 1, and a score already as its 0–100 position. */
function formatBenchmarkMetric(value: number | null | undefined, format: BenchmarkFormat): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "-";
  }
  switch (format) {
    case "percent":
      return `${(value * 100).toFixed(1)}%`;
    case "score":
      return `${value.toFixed(1)}%`;
    case "number":
      return value.toFixed(1);
    case "currency": {
      const absolute = Math.abs(value).toLocaleString("en-US", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });
      return `${value < 0 ? "-" : ""}$${absolute}`;
    }
  }
}

/** A benchmark result in its source's units; a score column's cells rescale results to 0–100, so its source numbers, such as ratings, show as plain numbers. */
export function formatBenchmarkSourceValue(value: number, format: BenchmarkFormat): string {
  return format === "score" ? formatSourceNumber(value) : formatBenchmarkMetric(value, format);
}

/** A gap between results of one benchmark, or their standard error, in its source's units. */
export function formatBenchmarkSpread(value: number, format: BenchmarkFormat): string {
  return format === "percent"
    ? `${(value * 100).toFixed(1)} pts`
    : formatBenchmarkSourceValue(value, format);
}

/** Keeps about three significant digits, never dropping whole digits and never more than three decimals. */
function formatSourceNumber(value: number): string {
  const decimals = Math.min(3, Math.max(0, 2 - Math.floor(Math.log10(Math.abs(value)))));
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDashboardMetric(
  value: number | string | null | undefined,
  column: DashboardMetricColumn,
) {
  if ("source" in column) {
    return formatTaskMetric(numberValue(value), column);
  }
  if ("benchmark" in column) {
    return formatBenchmarkMetric(numberValue(value), column.format);
  }
  if (column.group === "costs") {
    return formatCost(numberValue(value));
  }
  if (column.group === "speed") {
    return column.field === "throughput_tokens_per_second_median"
      ? formatCompactNumber(numberValue(value))
      : formatSeconds(numberValue(value));
  }
  if (column.field === "release") {
    return typeof value === "string" && value.length > 0 ? value.slice(0, 10) : "-";
  }
  if (column.field === "modalities") {
    return typeof value === "string" && value.length > 0 ? value : "-";
  }
  if (value === 1) {
    return "Yes";
  }
  if (value === 0) {
    return "No";
  }
  return "-";
}

function numberValue(value: number | string | null | undefined) {
  return typeof value === "number" ? value : null;
}
