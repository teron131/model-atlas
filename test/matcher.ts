/** Verifies model identity matching, provider preference, and benchmark attachment. */

import assert from "node:assert/strict";

import { INDEX_BENCHMARK_KEYS } from "../src/model-atlas/benchmarks/index-policy";
import {
  type BenchmarkObservationRow,
  buildBenchmarkObservationLookup,
} from "../src/model-atlas/benchmarks/observation";
import { BENCHMARK_OBSERVATION_BINDINGS } from "../src/model-atlas/benchmarks/registry";
import { STAGE_CONFIG } from "../src/model-atlas/config";
import { buildDebugTraceRows } from "../src/model-atlas/database/debug-trace";
import { buildMatchDiagnostics } from "../src/model-atlas/identity";
import { modelNameIdentityKey } from "../src/model-atlas/identity/matching/name-tokens";
import { runMatcher } from "../src/model-atlas/identity/matching/pipeline";
import type {
  MatcherSourceModel,
  ModelsDevModel,
  PreferredProviderPools,
} from "../src/model-atlas/identity/matching/types";
import { assignBenchmarksToVariants } from "../src/model-atlas/pipeline/benchmark-rows";
import { deriveModelStats } from "../src/model-atlas/pipeline/derivation";
import { modelRowsFromMatchDiagnostics } from "../src/model-atlas/pipeline/matched-rows";
import { buildModelVariants } from "../src/model-atlas/pipeline/model-catalog";
import { buildVersionReplacementMatchSlugOverrides } from "../src/model-atlas/pipeline/selection/version-replacement";
import {
  type ArtificialAnalysisBenchmarkResourceRow,
  buildArtificialAnalysisResourceLookup,
  buildArtificialAnalysisSourceDefaultResourceLookup,
} from "../src/model-atlas/sources/artificial-analysis/benchmark-resources";
import { insertArtificialAnalysisRawModels } from "../src/model-atlas/sources/artificial-analysis/write";
import type { ModelAtlasSourceData } from "../src/model-atlas/sources/assembly";
import type { OpenRouterSourcePayload } from "../src/model-atlas/sources/openrouter";
import { insertOpenRouterRawRows } from "../src/model-atlas/sources/openrouter/write";
import {
  buildRiemannBenchMap,
  findRiemannBenchScore,
} from "../src/model-atlas/sources/surge/riemann-bench";
import { buildTerminalBenchMap } from "../src/model-atlas/sources/terminal-bench/leaderboard";
import type { SourceSnapshots } from "../src/model-atlas/sources/types";
import {
  buildValsIndexMap,
  type ValsIndexModelScoreRow,
} from "../src/model-atlas/sources/vals/index-benchmark";
import { loadLiveOpenRouterStats } from "../src/model-atlas/stats/live";
import { SnapshotRowCollector } from "./model-atlas-fixtures";

const sourceRows: MatcherSourceModel[] = [
  source("example-medium-3-5", "Example Medium 3.5"),
  source("example-medium-3", "Example Medium 3"),
];

assert.equal(
  modelNameIdentityKey("google/gemini-3-flash-preview"),
  modelNameIdentityKey("Gemini 3 Flash"),
);
assert.notEqual(
  modelNameIdentityKey("google/gemini-3.1-pro-preview"),
  modelNameIdentityKey("Gemini 3.5 Pro"),
);
assert.equal(modelNameIdentityKey("Muse Wonder 1.0"), modelNameIdentityKey("Muse Wonder"));
assert.equal(modelNameIdentityKey("meta/muse-wonder-1.0"), modelNameIdentityKey("Muse Wonder"));
assert.equal(
  modelNameIdentityKey("Muse Wonder 1.0 (high)"),
  modelNameIdentityKey("Muse Wonder (high)"),
);
assert.notEqual(modelNameIdentityKey("Muse Wonder 1.0"), modelNameIdentityKey("Muse Wonder Full"));
assert.notEqual(modelNameIdentityKey("Muse Wonder 1.1"), modelNameIdentityKey("Muse Wonder"));
assert.equal(
  modelNameIdentityKey("Muse Ember 1.0 (max)"),
  modelNameIdentityKey("Muse Ember (max)"),
);
assert.notEqual(modelNameIdentityKey("Muse Ember 1.1"), modelNameIdentityKey("Muse Ember"));
assert.notEqual(modelNameIdentityKey("Beam 1.0"), modelNameIdentityKey("Beam"));
assert.equal(
  modelNameIdentityKey("DeepSeek-V4.1-Flash-20261214 (max)"),
  modelNameIdentityKey("deepseek/deepseek-v4.1-flash-1214 (max)"),
  "DeepSeek's dated releases are the same with or without the year",
);
assert.notEqual(
  modelNameIdentityKey("DeepSeek-V4.1-Flash-20261214"),
  modelNameIdentityKey("deepseek/deepseek-v4.1-flash-1017"),
);
assert.equal(
  modelNameIdentityKey("Gemini Neon (high)"),
  modelNameIdentityKey("google/gemini-4-neon (high)"),
);
assert.equal(modelNameIdentityKey("Gemini Helium"), modelNameIdentityKey("google/gemini-helium"));
assert.notEqual(modelNameIdentityKey("Gemini Neon"), modelNameIdentityKey("Gemini Helium"));

// Provider identity is a prerequisite, even when another publisher's base model has a stronger name score.
const publisherMatches = buildMatchDiagnostics({
  artificialAnalysisRows: [
    { model_id: "nvidia/llama-3-1-nemotron-instruct-70b", name: "Llama 3.1 Nemotron 70B" },
    { model_id: "meta/llama-3-instruct-8b", name: "Llama 3 8B" },
    { model_id: "alibaba/qwen3-32b", name: "Qwen3 32B" },
  ],
  modelsDevModels: [
    model("openrouter", "meta-llama/llama-3.1-70b-instruct", "Llama 3.1 70B Instruct"),
    model("openrouter", "sao10k/l3-lunaris-8b", "Llama 3 8B Lunaris"),
    model("openrouter", "qwen/qwen3-32b", "Qwen3 32B"),
  ],
  matcherConfig: STAGE_CONFIG.matcher,
});
assert.deepEqual(
  publisherMatches.models.map((row) => row.best_match?.model_id ?? null),
  [null, null, "qwen/qwen3-32b"],
  "publisher namespaces must block base/fine-tune substitutions while retaining known organization aliases",
);

const providerPrefixMatches = buildMatchDiagnostics({
  artificialAnalysisRows: [
    { model_id: "tencent/tencent-hy4", name: "Tencent Hy4" },
    { model_id: "deepseek/deepseek-v3", name: "DeepSeek V3" },
    { model_id: "aws/amazon-ergo", name: "Amazon Ergo" },
  ],
  modelsDevModels: [
    model("openrouter", "amazon/ergo-1.0", "Ergo 1.0"),
    model("openrouter", "tencent/hy4", "Hy4"),
    model("vercel", "tencent/hy4-preview", "Tencent Hy4 Preview"),
    model("openrouter", "deepseek/deepseek-v3", "DeepSeek V3"),
  ],
  matcherConfig: STAGE_CONFIG.matcher,
});
assert.deepEqual(
  providerPrefixMatches.models.map((row) => row.best_match?.model_id ?? null),
  ["tencent/hy4", "deepseek/deepseek-v3", "amazon/ergo-1.0"],
  "a source name led by its own provider's name matches the catalog's plain name ahead of a preview whose name alone carries the provider, while a provider word the catalog id also carries stays part of the name",
);

const turboReleases = [
  {
    ...model("openrouter", "openai/gpt-4-turbo", "GPT-4 Turbo"),
    model: { name: "GPT-4 Turbo", release_date: "2023-11-06" },
  },
  {
    ...model("openai", "gpt-4-turbo-2024-04-09", "GPT-4 Turbo"),
    model: { name: "GPT-4 Turbo", release_date: "2024-04-09" },
  },
];
const releaseMatches = buildMatchDiagnostics({
  artificialAnalysisRows: [
    {
      model_id: "openai/gpt-4-turbo",
      name: "GPT-4 Turbo (April 2024)",
      release_date: "2023-11-06",
    },
    { model_id: "openai/gpt-4-turbo", name: "GPT-4 Turbo (Nov 2023)" },
    { model_id: "openai/gpt-4-turbo", name: "GPT-4 Turbo", release_date: "2024-04-09" },
  ],
  modelsDevModels: turboReleases,
  maxCandidates: 1,
  matcherConfig: STAGE_CONFIG.matcher,
});
assert.deepEqual(
  releaseMatches.models.map((row) => row.best_match?.model_id),
  ["gpt-4-turbo-2024-04-09", "openai/gpt-4-turbo", "openai/gpt-4-turbo"],
  "explicit release labels constrain candidates before truncation, while a generic launch date cannot replace the source version",
);
assert.equal(
  buildMatchDiagnostics({
    artificialAnalysisRows: [{ model_id: "openai/gpt-4-turbo", name: "GPT-4 Turbo (Apr 2024)" }],
    modelsDevModels: [model("openrouter", "openai/gpt-4-turbo", "GPT-4 Turbo")],
    matcherConfig: STAGE_CONFIG.matcher,
  }).models[0]!.best_match,
  null,
  "an undated catalog alias cannot establish a specifically dated release",
);
assert.equal(
  modelNameIdentityKey("GPT-4 (November '23)"),
  modelNameIdentityKey("GPT-4 (Nov 2023)"),
);
assert.notEqual(modelNameIdentityKey("Example+"), modelNameIdentityKey("Example"));

const providerPools: PreferredProviderPools = {
  openRouter: [
    model("openrouter", "example/example-medium-3-5", "Example Medium 3.5"),
    model("openrouter", "example/example-medium-3.1", "Example Medium 3.1"),
  ],
  fallback: [model("fallback", "example/example-medium-3.5", "Example Medium Latest")],
};

const preferredProviderOutput = runMatcher(sourceRows, providerPools, 5, STAGE_CONFIG.matcher);

assert.equal(
  preferredProviderOutput.models[0]?.best_match?.provider_id,
  "openrouter",
  "OpenRouter should remain the preferred identity even when fallback providers expose an exact slug",
);
assert.equal(preferredProviderOutput.models[0]?.best_match?.model_id, "example/example-medium-3-5");
assert.equal(
  preferredProviderOutput.models[1]?.best_match,
  null,
  "an older numeric version should not match a newer OpenRouter sibling when the exact row is absent",
);

const exactFallbackOutput = runMatcher(
  [source("claude-fable-5", "anthropic/claude-fable-5")],
  {
    openRouter: [model("openrouter", "~anthropic/claude-fable-latest", "Claude Fable Latest")],
    fallback: [model("anthropic", "claude-fable-5", "Claude Fable 5")],
  },
  5,
  STAGE_CONFIG.matcher,
);

assert.equal(
  exactFallbackOutput.models[0]?.best_match?.provider_id,
  "anthropic",
  "an exact trusted-provider row should beat a weak OpenRouter latest alias",
);
assert.equal(exactFallbackOutput.models[0]?.best_match?.model_id, "claude-fable-5");

const unsafeVersionOutput = runMatcher(
  [source("grok-4-20-0309", "Grok 4.20")],
  {
    openRouter: [model("openrouter", "x-ai/grok-4.5", "Grok 4.5")],
    fallback: [],
  },
  5,
  STAGE_CONFIG.matcher,
);
assert.equal(
  unsafeVersionOutput.models[0]?.best_match,
  null,
  "different secondary version numbers must not attach to a nearby model",
);

const reorderedClaudeOutput = runMatcher(
  [source("claude-3-opus", "Claude 3 Opus")],
  {
    openRouter: [
      model("openrouter", "anthropic/claude-3-haiku", "Claude 3 Haiku"),
      model("openrouter", "anthropic/claude-opus-3", "Claude Opus 3"),
    ],
    fallback: [],
  },
  5,
  STAGE_CONFIG.matcher,
);
assert.equal(
  reorderedClaudeOutput.models[0]?.best_match?.model_id,
  "anthropic/claude-opus-3",
  "Claude tier and version identity should survive historical token reordering",
);

const compactClaudeVersionOutput = runMatcher(
  [source("claude-35-sonnet", "Claude 3.5 Sonnet")],
  {
    openRouter: [model("openrouter", "anthropic/claude-sonnet-3.5", "Claude Sonnet 3.5")],
    fallback: [],
  },
  5,
  STAGE_CONFIG.matcher,
);
assert.equal(
  compactClaudeVersionOutput.models[0]?.best_match?.model_id,
  "anthropic/claude-sonnet-3.5",
  "Claude's legacy compact 35 token should normalize to version 3.5",
);

const missingClaudeTierOutput = runMatcher(
  [source("claude-3-opus", "Claude 3 Opus")],
  {
    openRouter: [model("openrouter", "anthropic/claude-3-haiku", "Claude 3 Haiku")],
    fallback: [],
  },
  5,
  STAGE_CONFIG.matcher,
);
assert.equal(
  missingClaudeTierOutput.models[0]?.best_match,
  null,
  "Claude rows should remain unmatched when only a different tier is available",
);

const missingScaleOutput = runMatcher(
  [source("qwen3-5-2b", "Qwen3.5 2B")],
  {
    openRouter: [model("openrouter", "alibaba/qwen3.5-plus", "Qwen3.5 Plus")],
    fallback: [],
  },
  5,
  STAGE_CONFIG.matcher,
);
assert.equal(
  missingScaleOutput.models[0]?.best_match,
  null,
  "parameter-scale source rows must not attach to an unscaled catalog model",
);

const lowerValidVariantOutput = runMatcher(
  [source("example-3-flash", "Example 3 Flash")],
  {
    openRouter: [
      model("openrouter", "google/example-3", "Example 3 Flash"),
      model("openrouter", "google/example-3-flash-preview", "Example Preview"),
    ],
    fallback: [],
  },
  5,
  STAGE_CONFIG.matcher,
);
assert.deepEqual(
  lowerValidVariantOutput.models[0]?.candidates.map((candidate) => candidate.model_id),
  ["google/example-3", "google/example-3-flash-preview"],
  "diagnostics should retain the higher-ranked variant conflict",
);
assert.equal(
  lowerValidVariantOutput.models[0]?.best_match?.model_id,
  "google/example-3-flash-preview",
  "the matcher should select the first variant-compatible candidate",
);
assert.equal(lowerValidVariantOutput.matchedCount, 1);

const effortDiagnostics = buildMatchDiagnostics({
  matcherConfig: STAGE_CONFIG.matcher,
  artificialAnalysisRows: [
    {
      model_id: "example/example-3-max",
      name: "Example 3 Max Effort",
    },
  ],
  modelsDevModels: [
    model("openrouter", "example/example-3", "Example 3"),
    model("openrouter", "example/example-3-preview", "Example 3 Preview"),
  ],
});
const effortDiagnostic = effortDiagnostics.models[0];
assert.equal(
  effortDiagnostic?.best_match?.model_id,
  "example/example-3",
  "reasoning-effort suffixes should not be treated as model-variant labels",
);
assert.equal(effortDiagnostic?.artificial_analysis_id, "example/example-3-max");
assert.equal(effortDiagnostic?.artificial_analysis_name, "Example 3 Max Effort");
const effortTraceRows = buildDebugTraceRows(
  {
    artificialAnalysisRawRows: [
      {
        model_id: "example/example-3-max",
        name: "Example 3 Max Effort",
      },
    ],
    modelsDevPayload: {},
  } as unknown as SourceSnapshots,
  null,
  effortDiagnostics,
  STAGE_CONFIG.matcher,
);
assert.equal(
  effortTraceRows.find((row) => row.candidate_model_id === "example/example-3-preview")
    ?.rejection_reason,
  "lower_rank",
  "debug traces should use the same effort-normalized variant identity as selection",
);
assert.equal(effortTraceRows[0]?.artificial_analysis_id, "example/example-3-max");
assert.equal(effortTraceRows[0]?.artificial_analysis_name, "Example 3 Max Effort");

// Debug pointers must follow the writer's cumulative offsets, including optional endpoint summaries, series weights, and route prices.
const tracePayload: OpenRouterSourcePayload = {
  fetched_at_epoch_seconds: 1_800_000_000,
  directory: [{ slug: "example/example-3", permaslug: "example/example-3" }],
  models: [
    {
      id: "example/other",
      selected_permaslug: "example/other",
      candidate_permaslugs: ["example/other"],
      performance: { series_token_weights: { first: 10 } },
      route_prices: [
        {
          endpoint_id: "first",
          tokens: 10,
          input: 1,
          output: 2,
          cache_read: null,
          cache_write: null,
        },
      ],
    },
    {
      id: "example/example-3",
      selected_permaslug: "example/example-3",
      candidate_permaslugs: ["example/example-3"],
      performance: {
        throughput: { data: [{ y: { first: 80, second: 100 } }] },
        latency: { data: [{ y: { first: 2 } }] },
      },
      route_prices: [],
    },
    {
      id: "example/example-3-preview",
      selected_permaslug: null,
      candidate_permaslugs: [],
      performance: {},
      route_prices: [],
    },
  ],
};
const traceCollector = new SnapshotRowCollector();
insertOpenRouterRawRows(traceCollector, tracePayload);
const traceRawRows = [{ model_id: "example/other" }, { model_id: "example/example-3-max" }];
const traceSnapshots = {
  artificialAnalysisRawRows: traceRawRows,
  artificialAnalysisSelectedRows: [...traceRawRows].reverse(),
  modelsDevPayload: {},
  fetchedAt: { artificialAnalysis: tracePayload.fetched_at_epoch_seconds },
} as unknown as SourceSnapshots;
insertArtificialAnalysisRawModels(traceCollector, traceSnapshots);
const writtenAnalysisRows = traceCollector.records("artificial_analysis_raw_models");
const writtenStats = traceCollector
  .records("openrouter_raw_rows")
  .filter((row) => row.row_kind === "model_stats");
const linkedTraces = buildDebugTraceRows(
  traceSnapshots,
  tracePayload,
  effortDiagnostics,
  STAGE_CONFIG.matcher,
);
assert.equal(linkedTraces.length, 2);
for (const trace of linkedTraces) {
  const writtenAnalysis = writtenAnalysisRows.find(
    (row) => row.model_id === trace.artificial_analysis_id,
  );
  assert.ok(writtenAnalysis);
  assert.equal(
    trace.artificial_analysis_raw_row_index,
    writtenAnalysis.row_index,
    "debug traces must follow raw source order rather than the sorted leaderboard projection",
  );
  const written = writtenStats.find((row) => row.model_id === trace.openrouter_model_id);
  assert.ok(written);
  assert.equal(
    trace.openrouter_model_stats_row_index,
    written.row_index,
    "debug traces must point to the model_stats row emitted by the OpenRouter writer",
  );
}

const qwenMaxOutput = runMatcher(
  [source("qwen3-8-max", "Qwen3.8 Max")],
  {
    openRouter: [
      model("openrouter", "qwen/qwen3.8", "Qwen3.8"),
      model("openrouter", "qwen/qwen3.8-max", "Qwen3.8 Max"),
    ],
    fallback: [],
  },
  5,
  STAGE_CONFIG.matcher,
);
assert.equal(
  qwenMaxOutput.models[0]?.best_match?.model_id,
  "qwen/qwen3.8-max",
  "Qwen Max is a semantic model tier, not a reasoning-effort suffix",
);

const persistentEffortOutput = runMatcher(
  [source("gpt-6-3-astra-persistent", "GPT-6.3 Astra (Persistent)")],
  {
    openRouter: [model("openrouter", "openai/gpt-6.3-astra", "GPT-6.3 Astra")],
    fallback: [
      model("openai", "gpt-6.3-astra", "GPT-6.3 Astra"),
      model("openai", "gpt-6.3-astra-healthcare", "GPT-6.3 Astra Healthcare"),
      model("vercel", "openai/gpt-6.3-astra-fast", "GPT-6.3 Astra (Fast)"),
    ],
  },
  5,
  STAGE_CONFIG.matcher,
);
assert.match(
  persistentEffortOutput.models[0]?.best_match?.model_id ?? "",
  /^(?:openai\/)?gpt-6\.3-astra$/,
  "persistent is a reasoning effort of the model, not a name token that favors another product",
);

const shortExactIdentityOutput = runMatcher(
  [source("inkling", "Inkling"), source("claude-fable-5", "Claude Fable 5")],
  {
    openRouter: [
      model("openrouter", "thinkingmachines/inkling", "Inkling"),
      model("openrouter", "anthropic/claude-fable-5", "Claude Fable 5"),
    ],
    fallback: [],
  },
  5,
  STAGE_CONFIG.matcher,
);
assert.equal(
  shortExactIdentityOutput.models[0]?.best_match?.model_id,
  "thinkingmachines/inkling",
  "the population-relative void threshold must not discard an exact short identity",
);

const allVariantConflictsOutput = runMatcher(
  [source("example-3-pro", "Example 3 Pro")],
  {
    openRouter: [model("openrouter", "google/example-3", "Example 3 Pro")],
    fallback: [],
  },
  5,
  STAGE_CONFIG.matcher,
);
assert.equal(
  allVariantConflictsOutput.models[0]?.best_match,
  null,
  "the matcher decision must agree with downstream selection when every candidate has a variant conflict",
);
assert.equal(allVariantConflictsOutput.preVoidMatchedCount, 0);
assert.equal(allVariantConflictsOutput.matchedCount, 0);
assert.equal(allVariantConflictsOutput.unmatchedCount, 1);
assert.equal(
  allVariantConflictsOutput.models[0]?.candidates.length,
  1,
  "rejected candidates should remain available for diagnostics",
);

for (const [sourceSlug, sourceName, candidateId, candidateName] of [
  [
    "qwen3-30b-a3b-instruct",
    "Qwen3 30B A3B Instruct",
    "qwen/qwen3-vl-30b-a3b-instruct",
    "Qwen3 VL 30B A3B Instruct",
  ],
  [
    "qwen2-5-32b-instruct",
    "Qwen2.5 32B Instruct",
    "qwen/qwen-2.5-coder-32b-instruct",
    "Qwen2.5 Coder 32B Instruct",
  ],
  [
    "granite-4-0-h-small",
    "Granite 4.0 H Small",
    "ibm-granite/granite-4.0-h-micro",
    "Granite 4.0 H Micro",
  ],
  ["deepseek-v3-2-0925", "DeepSeek V3.2 0925", "deepseek/deepseek-v3", "DeepSeek V3 0324"],
] as const) {
  const conflictOutput = runMatcher(
    [source(sourceSlug, sourceName)],
    {
      openRouter: [model("openrouter", candidateId, candidateName)],
      fallback: [],
    },
    5,
    STAGE_CONFIG.matcher,
  );
  assert.equal(
    conflictOutput.models[0]?.best_match,
    null,
    `${sourceSlug} must not match a different model configuration or version`,
  );
}

const exactVisionLanguageOutput = runMatcher(
  [source("qwen3-vl-30b-a3b-instruct", "Qwen3 VL 30B A3B Instruct")],
  {
    openRouter: [
      model("openrouter", "qwen/qwen3-vl-30b-a3b-instruct", "Qwen3 VL 30B A3B Instruct"),
    ],
    fallback: [],
  },
  5,
  STAGE_CONFIG.matcher,
);
assert.equal(
  exactVisionLanguageOutput.models[0]?.best_match?.model_id,
  "qwen/qwen3-vl-30b-a3b-instruct",
  "an exact vision-language identity should remain matchable",
);

const unversionedCurrentModelOutput = runMatcher(
  [
    source("alpha-beta-charlie-delta", "Alpha Beta Charlie Delta"),
    source("muse-spark", "Muse Spark"),
    source("claude-fable-5", "Claude Fable 5"),
  ],
  {
    openRouter: [
      model("openrouter", "test/alpha-z", "Alpha Z"),
      model("vercel", "meta/muse-spark-1.1", "Muse Spark 1.1"),
      model("openrouter", "anthropic/claude-fable-5", "Claude Fable 5"),
    ],
    fallback: [],
  },
  5,
  STAGE_CONFIG.matcher,
);
assert.equal(
  unversionedCurrentModelOutput.models[1]?.best_match?.model_id,
  "meta/muse-spark-1.1",
  "an unversioned source family should match its current versioned catalog row",
);

const versionedResourceRow: ArtificialAnalysisBenchmarkResourceRow = {
  benchmark_key: "hle",
  source_url: "https://artificialanalysis.ai/evaluations/humanitys-last-exam",
  benchmark_version: null,
  model_id: "example/example-v4-flash",
  model: "Example V4 Flash 0731 (max)",
  provider: "Example",
  provider_id: "example",
  reasoning_effort: "max",
  score: 0.36,
  task_run_count: 100,
  cost_per_task_usd: 0.01,
  seconds_per_task: 200,
  tokens_per_task: 30_000,
  input_tokens_per_task: 500,
  output_tokens_per_task: 29_500,
  answer_tokens_per_task: 500,
  reasoning_tokens_per_task: 29_000,
};
const versionedAliasSourceData = modelStatsSourceData([
  sourceModel("example/example-v4-flash", 50, "max"),
  sourceModel("example/example-v4-flash-non-reasoning", 28),
]);
versionedAliasSourceData.artificialAnalysisBenchmarkResources = {
  rows: [versionedResourceRow],
  observationLookup: buildArtificialAnalysisResourceLookup([versionedResourceRow]),
  sourceDefaultLookup: buildArtificialAnalysisSourceDefaultResourceLookup([versionedResourceRow]),
};
const versionedAliasModels = [
  model("openrouter", "example/example-v4-flash", "Example V4 Flash"),
  model("openrouter", "example/example-v4-flash-0731", "Example V4 Flash 0731"),
];
versionedAliasSourceData.modelsDev = {
  rows: versionedAliasModels,
  byId: new Map(
    versionedAliasModels.map((modelsDevModel) => [modelsDevModel.model_id, modelsDevModel]),
  ),
};
const singleAuthorityVersionDerivation = await deriveModelStats(versionedAliasSourceData, {
  loadOpenRouter: async () => ({ rawPayload: null }),
});
assert.equal(
  singleAuthorityVersionDerivation.matchDiagnostics.models[0]?.best_match?.model_id,
  "example/example-v4-flash",
  "one benchmark authority should not replace a source route by itself",
);

const sourceLabelVersionData = modelStatsSourceData([
  {
    ...sourceModel("alibaba/qwen3-8-max", 45),
    name: "Qwen3.8 Max (0902)",
  },
]);
const sourceLabelVersionModels = [
  model("openrouter", "alibaba/qwen3.8-max", "Qwen3.8 Max"),
  model("vercel", "alibaba/qwen3.8-max-0902", "Qwen3.8 Max 0902"),
];
sourceLabelVersionData.modelsDev = {
  rows: sourceLabelVersionModels,
  byId: new Map(sourceLabelVersionModels.map((modelRow) => [modelRow.model_id, modelRow])),
};
sourceLabelVersionData.valsIndex = { rows: [], rowsByModelName: new Map() };
assert.equal(
  buildVersionReplacementMatchSlugOverrides(sourceLabelVersionData).get("alibaba/qwen3-8-max"),
  "qwen3-8-max-0902",
  "a unique dated source label and matching catalog route should resolve the undated source identity",
);
const conflictingValsRow: ValsIndexModelScoreRow = {
  task: "overall",
  task_label: "Overall",
  model_id: "alibaba/qwen3.8-max-0803",
  model: "qwen3.8-max-0803",
  base_model: "qwen3.8-max-0803",
  reasoning_effort: null,
  provider: "Alibaba",
  score: 0.6,
  observed_at: "2026-10-07",
  metadata: { benchmark_version: "2.2", benchmark_count: 8 },
};
assert.equal(
  buildVersionReplacementMatchSlugOverrides({
    ...sourceLabelVersionData,
    valsIndex: { rows: [conflictingValsRow], rowsByModelName: new Map() },
  }).has("alibaba/qwen3-8-max"),
  false,
  "a source label and Vals naming different dates must not choose a replacement route",
);

const valsVersionRow: ValsIndexModelScoreRow = {
  task: "overall",
  task_label: "Overall",
  model_id: "example/example-v4-flash-0731",
  model: "example-v4-flash-0731",
  base_model: "example-v4-flash-0731",
  reasoning_effort: null,
  provider: "Example",
  score: 0.64,
  observed_at: "2026-10-07",
  metadata: { benchmark_version: "2.2", benchmark_count: 8 },
};
versionedAliasSourceData.valsIndex = {
  rows: [valsVersionRow],
  rowsByModelName: buildValsIndexMap([valsVersionRow]),
};
const versionedAliasDerivation = await deriveModelStats(versionedAliasSourceData, {
  loadOpenRouter: async () => ({ rawPayload: null }),
});
const versionedAliasMatch = versionedAliasDerivation.matchDiagnostics.models[0];
assert.equal(
  versionedAliasMatch?.best_match?.model_id,
  "example/example-v4-flash-0731",
  "matching catalog and Vals versions should resolve an unversioned source alias",
);
assert.equal(
  versionedAliasMatch?.artificial_analysis_id,
  "example/example-v4-flash",
  "version evidence must not rewrite the upstream source identity",
);
const versionedAliasRows = versionedAliasDerivation.modelRows.filter(
  (row) => row.id === "example/example-v4-flash-0731",
);
assert.equal(
  versionedAliasRows.some(
    (row) => row.artificial_analysis_id === "example/example-v4-flash-non-reasoning",
  ),
  false,
  "the replacement should discard the older effort observation",
);
assert.equal(versionedAliasRows.filter((row) => row.artificial_analysis_id != null).length, 1);
assert.equal(
  versionedAliasRows.every((row) => row.name === "Example V4 Flash"),
  true,
);
assert.equal(
  versionedAliasRows[0]?.version_replacement_source_id,
  "example/example-v4-flash",
  "the replacement row should retain its prior snapshot identity for freshness comparison",
);

const valsVersionSourceData = modelStatsSourceData([
  sourceModel("example/example-v4-flash", 50, "max"),
  sourceModel("example/example-v4-flash-non-reasoning", 28),
]);
valsVersionSourceData.modelsDev = versionedAliasSourceData.modelsDev;
valsVersionSourceData.artificialAnalysisBenchmarkResources = {
  rows: [],
  observationLookup: new Map(),
  sourceDefaultLookup: new Map(),
};
valsVersionSourceData.valsIndex = {
  rows: [valsVersionRow],
  rowsByModelName: buildValsIndexMap([valsVersionRow]),
};
const valsVersionDerivation = await deriveModelStats(valsVersionSourceData, {
  loadOpenRouter: async () => ({ rawPayload: null }),
});
assert.equal(
  valsVersionDerivation.matchDiagnostics.models[0]?.best_match?.model_id,
  "example/example-v4-flash-0731",
  "catalog and Vals agreement should replace an unversioned source alias without a dated AA label",
);
assert.equal(
  valsVersionDerivation.modelRows.some(
    (row) => row.artificial_analysis_id === "example/example-v4-flash-non-reasoning",
  ),
  false,
  "a confirmed catalog version should discard sibling source observations",
);
const valsVersionSourceRow = valsVersionDerivation.modelRows.find(
  (row) => row.artificial_analysis_id === "example/example-v4-flash",
);
assert.equal(
  valsVersionSourceRow?.version_replacement_source_id,
  "example/example-v4-flash",
  "catalog and Vals agreement should activate replacement scoring policy",
);

const semanticVersionResourceRow = {
  ...versionedResourceRow,
  model_id: "example/example-5",
  model: "Example 5.5 (max)",
};
const semanticVersionValsRow = {
  ...valsVersionRow,
  model_id: "example/example-5.5",
  model: "example-5.5",
};
const semanticVersionSourceData = modelStatsSourceData([
  sourceModel("example/example-5", 50, "max"),
]);
semanticVersionSourceData.artificialAnalysisBenchmarkResources = {
  rows: [semanticVersionResourceRow],
  observationLookup: buildArtificialAnalysisResourceLookup([semanticVersionResourceRow]),
  sourceDefaultLookup: buildArtificialAnalysisSourceDefaultResourceLookup([
    semanticVersionResourceRow,
  ]),
};
semanticVersionSourceData.valsIndex = {
  rows: [semanticVersionValsRow],
  rowsByModelName: buildValsIndexMap([semanticVersionValsRow]),
};
const semanticVersionModels = [
  model("openrouter", "example/example-5", "Example 5"),
  model("openrouter", "example/example-5.5", "Example 5.5"),
];
semanticVersionSourceData.modelsDev = {
  rows: semanticVersionModels,
  byId: new Map(
    semanticVersionModels.map((modelsDevModel) => [modelsDevModel.model_id, modelsDevModel]),
  ),
};
assert.deepEqual(
  [...buildVersionReplacementMatchSlugOverrides(semanticVersionSourceData)],
  [],
  "a semantic model version must not be interpreted as a dated alias suffix",
);
const semanticVersionDerivation = await deriveModelStats(semanticVersionSourceData, {
  loadOpenRouter: async () => ({ rawPayload: null }),
});
assert.equal(
  semanticVersionDerivation.matchDiagnostics.models[0]?.best_match?.model_id,
  "example/example-5",
  "a semantic successor must remain distinct even when AA and Vals both report it",
);

const sourceData = modelStatsSourceData([
  sourceModel("google/example-2-5-flash", 20, "high"),
  sourceModel("google/example-2-5-flash-non-reasoning", 10, "none"),
  sourceModel("google/example-3-pro", 50),
]);
const matchDiagnostics = buildMatchDiagnostics({
  matcherConfig: STAGE_CONFIG.matcher,
  artificialAnalysisRows: sourceData.artificialAnalysis.rows,
  modelsDevModels: sourceData.modelsDev.rows,
});
const sharedDerivation = await deriveModelStats(sourceData, {
  loadOpenRouter: async (modelIds) => {
    assert.deepEqual(
      modelIds,
      ["google/example-2.5-flash"],
      "catalog-only and unqualified routes must not trigger OpenRouter fetching",
    );
    return {
      rawPayload: null,
      cacheStatus: "cached",
    };
  },
});
assert.deepEqual(
  sharedDerivation.matchDiagnostics,
  matchDiagnostics,
  "live and persisted derivation should consume the same finalized matcher decisions",
);
assert.equal(sharedDerivation.openRouterLoad.cacheStatus, "cached");
assert.ok(
  sharedDerivation.modelRows.length > 0,
  "fetch filtering must retain the scoring population",
);
const uncoveredSourceData = modelStatsSourceData([]);
const uncoveredCatalogModel = model("openrouter", "uncovered/unqualified", "Unqualified");
uncoveredSourceData.modelsDev = {
  rows: [uncoveredCatalogModel],
  byId: new Map([[uncoveredCatalogModel.model_id, uncoveredCatalogModel]]),
};
const originalFetch = globalThis.fetch;
let openRouterRequests = 0;
globalThis.fetch = async (input) => {
  if (new URL(String(input)).hostname === "openrouter.ai") openRouterRequests++;
  throw new Error("Offline derivation check");
};
try {
  const uncovered = await deriveModelStats(uncoveredSourceData, {
    loadOpenRouter: loadLiveOpenRouterStats,
  });
  assert.ok(uncovered.modelRows.length > 0);
  assert.equal(
    openRouterRequests,
    0,
    "the direct live workflow must also skip an empty eligible cohort",
  );
} finally {
  globalThis.fetch = originalFetch;
}
const scoredModels = [
  { id: "google/example-2-5-flash", score: 0.9 },
  { id: "google/example-2-5-flash-lite", score: 0.0001 },
];
const scoredSourceData = modelStatsSourceData(
  scoredModels.map(({ id, score }) => sourceModel(id, score * 100)),
);
reportObservations(
  scoredSourceData,
  scoredModels.map(({ id, score }) => ({ id, name: id, effort: null, value: score })),
  () => true,
);
await deriveModelStats(scoredSourceData, {
  loadOpenRouter: async (modelIds) => {
    assert.deepEqual(
      modelIds,
      ["google/example-2.5-flash"],
      "the lower-scoring model must be removed before the network loader despite complete benchmark inputs",
    );
    return { rawPayload: null };
  },
});
const unmatchedProDiagnostics = matchDiagnostics.models.find(
  (model) => model.artificial_analysis_slug === "example-3-pro",
);
assert.equal(
  unmatchedProDiagnostics?.best_match,
  null,
  "diagnostics must not count a row that stats selection rejects for variant conflicts",
);
assert.equal(matchDiagnostics.matched_count, 2);
assert.equal(matchDiagnostics.unmatched_count, 1);
assert.ok(
  unmatchedProDiagnostics != null && unmatchedProDiagnostics.candidates.length > 0,
  "variant-rejected candidates should remain inspectable",
);
const unmatchedProTraceRows = buildDebugTraceRows(
  {
    artificialAnalysisRawRows: [],
    modelsDevPayload: {},
  } as unknown as SourceSnapshots,
  null,
  matchDiagnostics,
  STAGE_CONFIG.matcher,
).filter((row) => row.artificial_analysis_slug === "example-3-pro");
assert.ok(unmatchedProTraceRows.length > 0);
assert.equal(
  unmatchedProTraceRows.some((row) => row.selected),
  false,
  "debug traces should consume the finalized matcher decision",
);
assert.equal(
  unmatchedProTraceRows.every((row) => row.rejection_reason === "variant_conflict"),
  true,
  "debug traces should explain matcher-owned variant rejections",
);
const matchedRows = modelRowsFromMatchDiagnostics(sourceData, matchDiagnostics);
const sharedSlugSources = [
  {
    model_id: "xai/shared-model",
    name: "Shared model",
    provider: "xai",
    intelligence: { intelligence_index: 40 },
    input_modalities: ["text"],
  },
  {
    model_id: "spacexai/shared-model",
    name: "Shared model",
    provider: "spacexai",
    intelligence: { intelligence_index: 27 },
    input_modalities: [],
  },
];
for (const rows of [sharedSlugSources, [...sharedSlugSources].reverse()]) {
  const diagnostics = buildMatchDiagnostics({
    matcherConfig: STAGE_CONFIG.matcher,
    artificialAnalysisRows: rows,
    modelsDevModels: [],
  });
  const matched = modelRowsFromMatchDiagnostics(
    {
      ...sourceData,
      artificialAnalysis: { rows, byId: new Map(rows.map((row) => [row.model_id, row])) },
    },
    diagnostics,
  );
  assert.deepEqual(
    matched
      .map((row) => [
        row.artificial_analysis_id,
        row.intelligence,
        (row.modalities as { input: string[] }).input,
      ])
      .sort(),
    sharedSlugSources.map((row) => [row.model_id, row.intelligence, row.input_modalities]).sort(),
    "Each match must keep its exact source observation when provider aliases share a slug, regardless of cache ordering",
  );
}
const aliasSources = [
  { model_id: "nvidia/nvidia-nemotron-3-ultra-550b-a55b", name: "Nemotron 3 Ultra" },
  { model_id: "google/gemini-3-1-flash-lite-preview", name: "Gemini 3.1 Flash-Lite" },
];
const aliasRows = modelRowsFromMatchDiagnostics(
  {
    ...sourceData,
    artificialAnalysis: {
      rows: aliasSources,
      byId: new Map(aliasSources.map((row) => [row.model_id, row])),
    },
  },
  buildMatchDiagnostics({
    matcherConfig: STAGE_CONFIG.matcher,
    artificialAnalysisRows: aliasSources,
    modelsDevModels: [
      model("openrouter", "nvidia/nemotron-3-ultra-550b-a55b", "Nemotron 3 Ultra 550B A55B"),
      model("openrouter", "nvidia/nemotron-3-ultra-550b-a55b:free", "Nemotron 3 Ultra (free)"),
      model("openrouter", "google/gemini-3.1-flash-lite-preview", "Gemini 3.1 Flash Lite Preview"),
      model("openrouter", "google/gemini-3.1-flash-lite", "Gemini 3.1 Flash Lite"),
    ],
  }),
);
assert.deepEqual(
  aliasRows.map((row) => [row.artificial_analysis_id, row.artificial_analysis_alias]),
  [
    ["nvidia/nvidia-nemotron-3-ultra-550b-a55b", "Nemotron 3 Ultra"],
    ["google/gemini-3-1-flash-lite-preview", null],
  ],
  "a matched model keeps Artificial Analysis's name for other sources' results unless the matcher passed over a different model by that name, while a free route of the same model is no rival",
);
const matchedFlashRow = matchedRows.find(
  (row) => row.artificial_analysis_id === "google/example-2-5-flash",
);
const assignedFlashVariant = assignBenchmarksToVariants(
  buildModelVariants(matchedRows),
  sourceData,
).find((row) => row.id === "google/example-2.5-flash");
const noneEffortObservation = matchedRows.find(
  (row) => row.artificial_analysis_id === "google/example-2-5-flash-non-reasoning",
);

assert.equal(
  matchedFlashRow?.id,
  "google/example-2.5-flash",
  "an exact OpenRouter route should win over flash-lite or image siblings",
);
assert.equal(
  matchedRows.some((row) => row.artificial_analysis_id === "google/example-3-pro"),
  false,
  "image and latest routes should not stand in for a base source row",
);
assert.equal(
  asBenchmarks(matchedFlashRow).blueprint_bench_2,
  undefined,
  "default-variant benchmarks should not enter effort observations",
);
assert.equal(
  asBenchmarks(assignedFlashVariant).blueprint_bench_2,
  0.36,
  "an effort-less Blueprint-Bench 2 row should attach to the default variant",
);
assert.equal(
  asBenchmarks(assignedFlashVariant).gdp_xlsx,
  0.25,
  "GDP.xlsx scores should attach through normalized display-name matching",
);
assert.equal(
  asBenchmarks(assignedFlashVariant).riemann_bench,
  0.31,
  "Riemann-bench scores should attach through normalized display-name matching",
);
assert.equal(
  findRiemannBenchScore(
    ["Qwen3.7 Max"],
    buildRiemannBenchMap([
      {
        provider: "Qwen",
        model: "Qwen 3.7 Max (Thinking on)",
        score: 0.152,
        last_updated: null,
        version: null,
      },
    ]),
  ),
  0.152,
  "Riemann-bench names that differ only in version spacing still match",
);
assert.equal(
  asBenchmarks(assignedFlashVariant).vals_index,
  0.64,
  "Vals Index scores should attach through normalized model-id matching",
);
assert.equal(
  asScoringSources(matchedFlashRow).hle?.cost_per_task_usd,
  2,
  "AA resource rows should prefer exact source model id over a generic display-name match",
);
assert.equal(noneEffortObservation?.reasoning_effort, "none");
assert.equal(
  asScoringSources(noneEffortObservation).hle?.cost_per_task_usd,
  0.1,
  "matched effort rows should retain their exact resource observation",
);
assert.equal(asBenchmarks(assignedFlashVariant).hle, 0.4);

const uncatalogedEfforts = ["max", "high", "none"];
const uncatalogedSourceData = modelStatsSourceData(
  uncatalogedEfforts.map((effort) => ({
    model_id: `example/private-model-${effort === "none" ? "non-reasoning" : effort}`,
    name: `Private Model (${effort === "none" ? "Non-reasoning" : effort})`,
    provider: "example",
    output_modalities: ["text"],
    reasoning_effort: effort,
    intelligence: { intelligence_index: 75 },
  })),
);
// Standalone observations supply the breadth beside the AA index, with CAIS as the one further index.
const uncatalogedIndexKeys = new Set<string>(INDEX_BENCHMARK_KEYS);
reportObservations(
  uncatalogedSourceData,
  uncatalogedEfforts.map((effort) => ({
    id: `example/private-model-${effort === "none" ? "non-reasoning" : effort}`,
    name: `Private Model (${effort === "none" ? "Non-reasoning" : effort})`,
    effort,
    value: 0.7,
  })),
  (benchmark) => benchmark === "cais_capabilities_index" || !uncatalogedIndexKeys.has(benchmark),
);
const uncatalogedDerivation = await deriveModelStats(uncatalogedSourceData, {
  loadOpenRouter: async () => ({ rawPayload: null }),
});
assert.ok(uncatalogedDerivation.matchDiagnostics.models.every((model) => model.best_match == null));
const privateModels = uncatalogedDerivation.models.filter(
  (model) => model.id === "example/private-model",
);
assert.deepEqual(
  privateModels.map((model) => [model.id, model.reasoning_effort, "preview" in model]).sort(),
  [
    ["example/private-model", "high", false],
    ["example/private-model", "max", false],
    ["example/private-model", "none", false],
  ],
  "qualified benchmark-source identities survive an absent catalog without merging their reasoning configurations",
);
assert.ok(
  privateModels.every((model) => model.name === "Private Model"),
  "effort labels must not create separate base-model calibration or display identities",
);
assert.ok(
  privateModels.every(
    (model) => model.cost == null && model.context_window == null && model.release_date == null,
  ),
);

function source(sourceSlug: string, sourceName: string): MatcherSourceModel {
  return {
    sourceId: sourceSlug,
    sourceSlug,
    sourceName,
    sourceReleaseDate: null,
  };
}

function model(providerId: string, modelId: string, modelName: string): ModelsDevModel {
  return {
    provider_id: providerId,
    provider_name: providerId,
    model_id: modelId,
    model: {
      id: modelId,
      name: modelName,
      modalities: {
        output: ["text"],
      },
    },
  } as ModelsDevModel;
}

function sourceModel(
  modelId: string,
  intelligenceIndex: number,
  reasoningEffort: string | null = null,
): Record<string, unknown> {
  return {
    model_id: modelId,
    reasoning_effort: reasoningEffort,
    intelligence: { intelligence_index: intelligenceIndex },
    intelligence_index_cost: {},
  };
}

/** Reports each included observation-backed benchmark for the models, the path standalone results take into model rows. */
function reportObservations(
  sourceData: ModelAtlasSourceData,
  models: readonly { id: string; name: string; effort: string | null; value: number }[],
  includes: (benchmark: string) => boolean,
): void {
  for (const { benchmark, sourceDataKey } of BENCHMARK_OBSERVATION_BINDINGS) {
    if (!includes(benchmark)) continue;
    const rows: BenchmarkObservationRow[] = models.map(({ id, name, effort, value }) => ({
      benchmark_key: benchmark,
      source_url: "https://example.com/observations",
      model_id: id,
      model: name,
      base_model: name,
      reasoning_effort: effort,
      model_creator: null,
      rank: null,
      canonical_value: value,
      observed_at: null,
      metadata: {},
    }));
    sourceData[sourceDataKey] = { rows, rowsByModelName: buildBenchmarkObservationLookup(rows) };
  }
}

function modelStatsSourceData(
  artificialAnalysisRows: Record<string, unknown>[],
): ModelAtlasSourceData {
  const blueprintBenchRows: BenchmarkObservationRow[] = [
    {
      benchmark_key: "blueprint_bench_2",
      source_url: "https://epoch.ai/data/external_benchmarks/blueprint_bench_2.csv",
      model_id: "example-2.5-flash_unknown",
      model: "Example 2.5 Flash",
      base_model: "Example 2.5 Flash",
      reasoning_effort: null,
      model_creator: "Google",
      rank: null,
      canonical_value: 0.36,
      observed_at: null,
      metadata: {},
    },
  ];
  const gdpXlsxRows: BenchmarkObservationRow[] = [
    {
      benchmark_key: "gdp_xlsx",
      source_url: "https://surgehq.ai/benchmarks/gdp-xlsx",
      model_id: null,
      model: "Example 2.5 Flash (High reasoning)",
      base_model: "Example 2.5 Flash",
      reasoning_effort: "high",
      model_creator: "Google",
      rank: 1,
      canonical_value: 0.25,
      observed_at: "06/06/2026",
      metadata: {},
    },
  ];
  const riemannBenchModelScoreRows = [
    {
      provider: "Google",
      model: "Example 2.5 Flash (High reasoning)",
      score: 0.31,
      last_updated: "05/27/2026",
      version: null,
    },
  ];
  const valsIndexModelScoreRows: ValsIndexModelScoreRow[] = [
    {
      task: "overall",
      task_label: "Overall",
      model_id: "google/example-2.5-flash",
      model: "example-2.5-flash",
      base_model: "example-2.5-flash",
      reasoning_effort: null,
      provider: "Google",
      score: 0.64,
      observed_at: "2026-10-07",
      metadata: { benchmark_version: "2.2", benchmark_count: 8 },
    },
  ];
  const artificialAnalysisBenchmarkResourceRows: ArtificialAnalysisBenchmarkResourceRow[] = [
    {
      benchmark_key: "hle",
      source_url: "https://artificialanalysis.ai/evaluations/humanitys-last-exam",
      benchmark_version: null,
      model_id: "google/example-2-5-flash",
      model: "Example 2.5 Flash (high)",
      provider: "Google",
      provider_id: "google",
      reasoning_effort: "high",
      score: 0.4,
      task_run_count: 2,
      cost_per_task_usd: 2,
      seconds_per_task: 20,
      tokens_per_task: 200,
      input_tokens_per_task: 80,
      output_tokens_per_task: 120,
      answer_tokens_per_task: 40,
      reasoning_tokens_per_task: 80,
    },
    {
      benchmark_key: "hle",
      source_url: "https://artificialanalysis.ai/evaluations/humanitys-last-exam",
      benchmark_version: null,
      model_id: "google/example-2-5-flash-non-reasoning",
      model: "Example 2.5 Flash",
      provider: "Google",
      provider_id: "google",
      reasoning_effort: "none",
      score: 0.1,
      task_run_count: 2,
      cost_per_task_usd: 0.1,
      seconds_per_task: 2,
      tokens_per_task: 20,
      input_tokens_per_task: 8,
      output_tokens_per_task: 12,
      answer_tokens_per_task: 12,
      reasoning_tokens_per_task: 0,
    },
  ];
  const modelsDevModels = [
    model("openrouter", "google/example-2.5-flash-lite", "Example 2.5 Flash Lite"),
    model("openrouter", "google/example-2.5-flash-image", "Example Image"),
    model("openrouter", "google/example-2.5-flash", "Example 2.5 Flash"),
    model("openrouter", "google/example-3-pro-image-preview", "Example Pro Image"),
    model("openrouter", "~google/example-pro-latest", "Example Pro Latest"),
  ];
  const artificialAnalysisById = new Map<string, Record<string, unknown>>();
  for (const row of artificialAnalysisRows) {
    const modelId = row.model_id;
    if (typeof modelId === "string") {
      artificialAnalysisById.set(modelId, row);
    }
  }

  return {
    combinedBenchmarks: {},
    artificialAnalysis: {
      rows: artificialAnalysisRows,
      byId: artificialAnalysisById,
    },
    artificialAnalysisBenchmarkResources: {
      rows: artificialAnalysisBenchmarkResourceRows,
      observationLookup: buildArtificialAnalysisResourceLookup(
        artificialAnalysisBenchmarkResourceRows,
      ),
      sourceDefaultLookup: buildArtificialAnalysisSourceDefaultResourceLookup(
        artificialAnalysisBenchmarkResourceRows,
      ),
    },
    modelsDev: {
      rows: modelsDevModels,
      byId: new Map(
        modelsDevModels.map((modelsDevModel) => [modelsDevModel.model_id, modelsDevModel]),
      ),
    },
    arenaAgent: {
      rows: [],
      rowsByModelName: new Map(),
    },
    agentsLastExam: {
      rows: [],
      rowsByModelName: new Map(),
    },
    aleBench: {
      rows: [],
      sourceDefaultRows: [],
      rowsByModelName: new Map(),
    },
    aa3d: { rows: [], rowsByModelName: new Map() },
    arcAgi2: { rows: [], rowsByModelName: new Map() },
    arcAgi3: { rows: [], rowsByModelName: new Map() },
    automationBench: { rows: [], rowsByModelName: new Map() },
    bioMysteryBench: { rows: [], rowsByModelName: new Map() },
    blueprintBench: {
      rows: blueprintBenchRows,
      rowsByModelName: buildBenchmarkObservationLookup(blueprintBenchRows),
    },
    caisCapabilitiesIndex: { rows: [], rowsByModelName: new Map() },
    chartography: { rows: [], rowsByModelName: new Map() },
    chessPuzzles: { rows: [], rowsByModelName: new Map() },
    codeMigration: { rows: [], rowsByModelName: new Map() },
    cursorBench: { rows: [], rowsByModelName: new Map() },
    dayjobFinance: { rows: [], rowsByModelName: new Map() },
    dayjobHealthcare: { rows: [], rowsByModelName: new Map() },
    dayjobLaw: { rows: [], rowsByModelName: new Map() },
    dayjobTax: { rows: [], rowsByModelName: new Map() },
    ebrBench: { rows: [], rowsByModelName: new Map() },
    emb: { rows: [], rowsByModelName: new Map() },
    enigmaeval: { rows: [], rowsByModelName: new Map() },
    epochCapabilitiesIndex: { rows: [], rowsByModelName: new Map() },
    erqa: { rows: [], rowsByModelName: new Map() },
    financeAgent: { rows: [], rowsByModelName: new Map() },
    frontierCode: { rows: [], rowsByModelName: new Map() },
    frontierMathTier4: { rows: [], rowsByModelName: new Map() },
    gdpXlsx: {
      rows: gdpXlsxRows,
      rowsByModelName: buildBenchmarkObservationLookup(gdpXlsxRows),
    },
    gdpx: { rows: [], rowsByModelName: new Map() },
    handbookMd: { rows: [], rowsByModelName: new Map() },
    higgsfieldCodeToVideo: { rows: [], rowsByModelName: new Map() },
    intphys2: { rows: [], rowsByModelName: new Map() },
    mazeBench: { rows: [], rowsByModelName: new Map() },
    mindcube: { rows: [], rowsByModelName: new Map() },
    mirrorCode: { rows: [], rowsByModelName: new Map() },
    mysteryMechanism: { rows: [], rowsByModelName: new Map() },
    programBench: { rows: [], rowsByModelName: new Map() },
    riemannBench: {
      rows: riemannBenchModelScoreRows,
      rowsByModelName: buildRiemannBenchMap(riemannBenchModelScoreRows),
    },
    roboBench: { rows: [], rowsByModelName: new Map() },
    rsiBenchmark: { rows: [], rowsByModelName: new Map() },
    simpleQaVerified: { rows: [], rowsByModelName: new Map() },
    spatialviz: { rows: [], rowsByModelName: new Map() },
    sreBench: { rows: [], rowsByModelName: new Map() },
    sudoL7: { rows: [], rowsByModelName: new Map() },
    surgeIntelligenceIndex: { rows: [], rowsByModelName: new Map() },
    terminalBench: {
      rows: [],
      rowsByModelName: buildTerminalBenchMap([]),
    },
    terminalBenchScience: { rows: [], rowsByModelName: new Map() },
    textquests: { rows: [], rowsByModelName: new Map() },
    valsIndex: {
      rows: valsIndexModelScoreRows,
      rowsByModelName: buildValsIndexMap(valsIndexModelScoreRows),
    },
    vendingBench: { rows: [], rowsByModelName: new Map() },
    vibeCode: { rows: [], rowsByModelName: new Map() },
    voxelBench: { rows: [], rowsByModelName: new Map() },
    arenaWebDev: { rows: [], rowsByModelName: new Map() },
    weirdMl: { rows: [], rowsByModelName: new Map() },
  };
}

function asBenchmarks(row: Record<string, unknown> | undefined): Record<string, unknown> {
  return row?.benchmarks && typeof row.benchmarks === "object"
    ? (row.benchmarks as Record<string, unknown>)
    : {};
}

function asScoringSources(
  row: Record<string, unknown> | undefined,
): Record<string, ArtificialAnalysisBenchmarkResourceRow> {
  return row?.scoring_sources && typeof row.scoring_sources === "object"
    ? (row.scoring_sources as Record<string, ArtificialAnalysisBenchmarkResourceRow>)
    : {};
}
