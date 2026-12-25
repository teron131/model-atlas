/** Benchmark labels, display order, tooltips and weights as the reader sees them, derived once from the benchmark catalog, so graphs and tables name, order, and mark benchmarks alike. */

import {
  BENCHMARK_DISPLAY_ORDER,
  BENCHMARK_LABELS,
  BENCHMARK_TOOLTIPS,
} from "../../../src/model-atlas/benchmarks/catalog";
import type { ModelAtlasColumnTooltip } from "../../../src/model-atlas/config/tooltips";

export const benchmarkLabels: Readonly<Record<string, string>> = BENCHMARK_LABELS;
const benchmarkDisplayOrder = new Map(BENCHMARK_DISPLAY_ORDER.map((key, order) => [key, order]));

/** Apply the catalog's stable display order while keeping unknown payload keys deterministic. */
export function compareBenchmarkDisplayKeys(left: string, right: string): number {
  const orderDifference =
    (benchmarkDisplayOrder.get(left as keyof typeof BENCHMARK_LABELS) ?? Number.MAX_SAFE_INTEGER) -
    (benchmarkDisplayOrder.get(right as keyof typeof BENCHMARK_LABELS) ?? Number.MAX_SAFE_INTEGER);
  if (orderDifference !== 0) {
    return orderDifference;
  }
  const labelDifference = (benchmarkLabels[left] ?? left).localeCompare(
    benchmarkLabels[right] ?? right,
    "en",
    { sensitivity: "base" },
  );
  return labelDifference !== 0 ? labelDifference : left.localeCompare(right);
}

export const benchmarkTooltips: Readonly<Record<string, ModelAtlasColumnTooltip>> =
  Object.fromEntries(
    BENCHMARK_DISPLAY_ORDER.map((key) => {
      const tooltip = BENCHMARK_TOOLTIPS[key];
      const version = "version" in tooltip ? tooltip.version : null;
      return [
        key,
        {
          ...tooltip,
          title: BENCHMARK_LABELS[key],
          rows: version ? [["Version", `v${version}`], ...tooltip.rows] : tooltip.rows,
        },
      ];
    }),
  );

/** The two capability scores a benchmark's weight splits between. Each `key` also names its colour in globals.css, `--capability-KEY`. */
export const CAPABILITIES = [
  { key: "intelligence", name: "Intelligence" },
  { key: "agentic", name: "Agentic" },
] as const;

export type Capability = (typeof CAPABILITIES)[number]["key"];

export const capabilityNames = Object.fromEntries(
  CAPABILITIES.map(({ key, name }) => [key, name]),
) as Record<Capability, string>;

/** A weight fraction as a percent to one decimal, trailing zeros dropped: 0.25 → "25%", 0.123 → "12.3%". */
export function formatWeight(weight: number) {
  return `${Number((weight * 100).toFixed(1))}%`;
}
