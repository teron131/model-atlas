/** Checks descriptive resource normalization against effort duplication, sparse source slots, costly tails, incomplete telemetry, and scoring's estimates of missing amounts. */

import assert from "node:assert/strict";

import type { BenchmarkPortfolio } from "../src/model-atlas/benchmarks/factory";
import { INDEX_POLICIES } from "../src/model-atlas/benchmarks/index-policy";
import type { ModelAtlasModel } from "../src/model-atlas/pipeline/model-types";
import {
  prepareDisplayResourceRatios,
  resourceRatioObservations,
  resourceRatioReferences,
  summarizeResourceRatios,
} from "../src/model-atlas/stats/resource-ratios";
import { minimalModelAtlasPayload } from "./model-atlas-fixtures";

const entry = {
  group: "frontier",
  dimensionLoadings: { intelligence: 1, agentic: 0 },
  resourcePolicy: { source: "benchmark", unit: "per_task", tokenMeasure: "tokens" },
} as const;
const portfolio: BenchmarkPortfolio = {
  hle: entry,
  gdp_xlsx: entry,
  terminal_bench_science: entry,
};

function model(
  name: string,
  task_metrics: Record<string, unknown>,
  benchmarks: Record<string, number> = { hle: 0, gdp_xlsx: 0, terminal_bench_science: 0 },
  extra: Record<string, unknown> = {},
): ModelAtlasModel {
  return { id: name, name, task_metrics, benchmarks, ...extra } as unknown as ModelAtlasModel;
}

// A many-effort model has the same reference weight as a single-effort model.
const balanced = resourceRatioObservations(
  [
    model("Cheap", { hle: { cost: 1 } }),
    model("Cheap", { hle: { cost: 1 } }, undefined, { reasoning_effort: "high" }),
    model("Expensive", { hle: { cost: 9 } }),
  ],
  portfolio,
  "cost",
);
assert.equal(resourceRatioReferences(balanced).get("hle"), 5);
assert.equal(balanced[0]?.quality, 0);
assert.equal(resourceRatioReferences(balanced.slice(0, 2)).size, 0);

// Missing declared slots reserve their weight, and arbitrary published source rows retain provenance.
const sources = resourceRatioObservations(
  [
    model("Sources", {
      terminal_bench_science__source_a: { cost: 2, quality: 0 },
      terminal_bench_science__source_c: { cost: 4, quality: 0.7 },
      gdp_xlsx__source_b: { cost: 6, quality: 0.2 },
    }),
  ],
  portfolio,
  "cost",
);
assert.equal(
  sources.find((row) => row.benchmarkKey === "terminal_bench_science__source_c")?.weight,
  1 / 3,
);
assert.equal(sources.find((row) => row.benchmarkKey === "gdp_xlsx__source_b")?.weight, 1 / 2);
const preferred = resourceRatioObservations(
  [model("Direct", { hle: { cost: 3 }, hle__source_a: { cost: 8, quality: 0.1 } })],
  portfolio,
  "cost",
);
assert.equal(preferred.length, 1);
assert.equal(preferred[0]?.benchmarkKey, "hle");

// Generated tokens alone are not total tokens.
const incomplete = model("Incomplete", {
  hle: { output_tokens: 50 },
  gdp_xlsx: { input_tokens: 0, output_tokens: 70 },
  terminal_bench_science: { tokens: 90 },
});
const tokens = resourceRatioObservations([incomplete], portfolio, "tokens");
assert.deepEqual(
  tokens.map((row) => row.amount),
  [70, 90],
);
const timed = model("Timed", { hle: { output_tokens: 50 }, gdp_xlsx: { seconds: 3 } }, undefined, {
  speed: { throughput_tokens_per_second_median: 10 },
});
assert.deepEqual(
  resourceRatioObservations([timed], portfolio, "time").map((row) => row.amount),
  [3],
);

// Median aggregation resists an arbitrarily expensive minority tail and ignores unavailable references.
const rows = resourceRatioObservations(
  [
    model("Tail", {
      hle: { cost: 2 },
      gdp_xlsx: { cost: 2 },
      terminal_bench_science: { cost: 10000 },
    }),
  ],
  portfolio,
  "cost",
);
assert.deepEqual(summarizeResourceRatios(rows, new Map(rows.map((row) => [row.benchmarkKey, 1]))), {
  ratio: 2,
  benchmarkCount: 3,
  sourceCount: 3,
});
assert.deepEqual(summarizeResourceRatios(rows, new Map()), {
  ratio: null,
  benchmarkCount: 0,
  sourceCount: 0,
});

// Index telemetry supplies only residual observed breadth, with no output-only substitution for totals.
const indexPortfolio: BenchmarkPortfolio = {
  hle: entry,
  aa_intelligence_index: { ...entry, resourcePolicy: undefined },
};
const indexModel = model(
  "Index",
  { hle: { cost: 2, tokens: 40 }, artificial_analysis: { cost: 10, output_tokens: 500 } },
  { hle: 0.5, aa_intelligence_index: 50 },
);
const indexed = resourceRatioObservations([indexModel], indexPortfolio, "cost");
assert.equal(indexed.find((row) => row.benchmarkKey === "artificial_analysis")?.weight, 1);
assert.equal(resourceRatioObservations([indexModel], indexPortfolio, "tokens").length, 1);
assert.deepEqual(summarizeResourceRatios(indexed, new Map([["artificial_analysis", 1]])), {
  ratio: 10,
  benchmarkCount: 1,
  sourceCount: 1,
});
assert.deepEqual(
  summarizeResourceRatios(
    indexed.filter((row) => row.benchmarkKey === "artificial_analysis"),
    new Map([["artificial_analysis", 1]]),
  ),
  { ratio: 10, benchmarkCount: 1, sourceCount: 1 },
);

// With every mapped component present, an index stays extractable for index-only graph selections and adds coverage only for its components Atlas does not score.
const components = INDEX_POLICIES.aa_intelligence_index.componentBenchmarkKeys;
const completePortfolio: BenchmarkPortfolio = {
  ...Object.fromEntries(components.map((key) => [key, entry])),
  aa_intelligence_index: { ...entry, resourcePolicy: undefined },
};
const completeModel = model(
  "Complete",
  {
    ...Object.fromEntries(components.map((key) => [key, { cost: 2 }])),
    artificial_analysis: { cost: 10 },
  },
  { ...Object.fromEntries(components.map((key) => [key, 0.5])), aa_intelligence_index: 50 },
);
const completeRows = resourceRatioObservations([completeModel], completePortfolio, "cost");
assert.equal(completeRows.length, components.length + 1);
const completeReferences = new Map(completeRows.map((row) => [row.benchmarkKey, 1]));
assert.deepEqual(summarizeResourceRatios(completeRows, completeReferences), {
  ratio: 2,
  benchmarkCount: INDEX_POLICIES.aa_intelligence_index.representedBenchmarks,
  sourceCount: components.length + 1,
});
assert.deepEqual(
  summarizeResourceRatios(
    completeRows.filter((row) => row.baseBenchmarkKey === "aa_intelligence_index"),
    completeReferences,
  ),
  { ratio: 10, benchmarkCount: 1, sourceCount: 1 },
);
completeReferences.delete("hle");
assert.equal(
  summarizeResourceRatios(completeRows, completeReferences).sourceCount,
  components.length,
);

// Scoring's estimates join a variant's median at their evidence weight, never on a benchmark the row measured, and never in the counts.
const effortKeys = ["hle", "gdp_xlsx", "terminal_bench_science", "mlcr_aa", "critpt"];
const effortPortfolio: BenchmarkPortfolio = Object.fromEntries(
  effortKeys.map((key) => [key, entry]),
);
const amounts = (values: readonly number[]) =>
  Object.fromEntries(values.map((cost, index) => [effortKeys[index]!, { cost }]));
const qualities = Object.fromEntries(effortKeys.map((key) => [key, 0.5]));
const estimated = model("Estimated", amounts([1, 2, 4]), qualities, {
  estimated_task_metrics: {
    hle: { cost: { amount: 100, evidence_factor: 1 } },
    mlcr_aa: { cost: { amount: 8, evidence_factor: 0.5 } },
    critpt: { cost: { amount: 16, evidence_factor: 0.5 } },
  },
});
// Two other models at 1 hold every benchmark median at 1, so each ratio equals its amount.
const effortModels = [
  estimated,
  model("Other A", amounts([1, 1, 1, 1, 1]), qualities),
  model("Other B", amounts([1, 1, 1, 1, 1]), qualities),
];
const payload = minimalModelAtlasPayload({ fetchedAt: 123, models: effortModels });
payload.metadata.scoring.benchmark_portfolio = effortPortfolio;
const [withEstimates] = prepareDisplayResourceRatios(payload)(effortModels);
// Weights 1, 1, 1, 0.5, 0.5 on ratios 1, 2, 4, 8, 16 put the middle between 2 and 4.
assert.deepEqual(withEstimates?.cost, { ratio: 3, benchmarkCount: 3, sourceCount: 3 });

console.log("Resource ratio checks passed");
