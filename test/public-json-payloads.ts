/** Verify the public model boundary, the JSON slices, and when the site root answers with JSON. */

import assert from "node:assert/strict";

import { NextRequest } from "next/server";

import { dashboardJsonPayload } from "../app/api/dashboard/payload";
import {
  benchmarkIndexJsonPayload,
  benchmarkJsonPayload,
  coreJsonPayload,
  modelJsonPayload,
  publicJsonPayload,
  scoreJsonPayload,
} from "../app/api/public-json";
import { leaderboardRows } from "../app/dashboard/table/leaderboard-rows";
import { proxy } from "../proxy";
import {
  BENCHMARK_COLUMNS,
  BENCHMARK_LABELS,
} from "../src/model-atlas/benchmarks/catalog/presentation";
import type { BenchmarkObservationEvidenceRow } from "../src/model-atlas/benchmarks/observation";
import {
  publicModelFromCandidate,
  selectReferenceModels,
} from "../src/model-atlas/pipeline/selection/public-list";
import { compactModelVariants } from "../src/model-atlas/stats/model-variants";
import type { ModelAtlasPayload, ModelAtlasScoredCandidate } from "../src/model-atlas/stats/types";
import { minimalModelAtlasModel, minimalModelAtlasPayload } from "./model-atlas-fixtures";

const internalCandidate = {
  ...minimalModelAtlasModel({
    id: "provider/internal-candidate",
    name: "Internal Candidate",
  }),
  scoring_sources: {
    regression_probe: { raw_score: 0.8 },
  },
  source_default: true,
  internal_probe: "must not be public",
  component_scores: {
    intelligence_score: 80,
    agentic_score: 70,
  },
  scores: {
    intelligence_score: 80,
    agentic_score: 70,
    speed_score: 60,
    value_score: 50,
  },
} satisfies ModelAtlasScoredCandidate & { internal_probe: string };
const [referenceModel] = selectReferenceModels([internalCandidate], null);
assert.equal(
  referenceModel?.source_default,
  true,
  "the source-default mark must reach the final scoring pass, which reads it for the shared coverage multiplier",
);
const projectedPublicModel = publicModelFromCandidate(referenceModel!);
assert.deepEqual(
  Object.keys(projectedPublicModel ?? {}).sort(),
  Object.keys(
    minimalModelAtlasModel({
      id: "provider/internal-candidate",
      name: "Internal Candidate",
    }),
  ).sort(),
  "public selection should project candidates onto the exact public model surface",
);
assert.equal(
  "scoring_sources" in (projectedPublicModel ?? {}),
  false,
  "public selection should not expose scoring provenance",
);

// Route collapse must retain the winner's evidence even when a free route appears later.
const freeRoute = {
  ...internalCandidate,
  id: `${internalCandidate.id}:free`,
  scoring_sources: { regression_probe: { raw_score: 0.1 } },
};
for (const candidates of [
  [internalCandidate, freeRoute],
  [freeRoute, internalCandidate],
]) {
  const [selected] = selectReferenceModels(candidates, null);
  assert.equal(selected?.id, internalCandidate.id);
  assert.deepEqual(selected?.scoring_sources, internalCandidate.scoring_sources);
  assert.equal("scoring_sources" in publicModelFromCandidate(selected!)!, false);
}

const sparseResourceCandidate: ModelAtlasScoredCandidate = {
  ...internalCandidate,
  id: "provider/sparse-resource-candidate",
  name: "Sparse Resource Candidate",
  scores: {
    ...internalCandidate.scores,
    speed_score: null,
    value_score: null,
  },
};
const [sparseResourceModel] = selectReferenceModels([sparseResourceCandidate], null);
assert.deepEqual(
  sparseResourceModel?.scores,
  {
    intelligence_score: 80,
    agentic_score: 70,
    speed_score: null,
    value_score: null,
  },
  "public selection should preserve models without optional resource scores",
);

const lowScoreCandidate: ModelAtlasScoredCandidate = {
  ...internalCandidate,
  id: "provider/low-score",
  name: "Low Score",
  component_scores: {
    ...internalCandidate.component_scores,
    intelligence_score: 5,
    agentic_score: 4,
  },
  scores: {
    ...internalCandidate.scores,
    intelligence_score: 5,
    agentic_score: 4,
  },
};
assert.equal(
  selectReferenceModels([lowScoreCandidate], null).length,
  1,
  "low finite scores should remain public when evidence admission is handled separately",
);

const reasoningEffortModels = selectReferenceModels(
  [
    {
      ...internalCandidate,
      reasoning_effort: "high",
      benchmarks: { arc_agi_3: 0.3016 },
      benchmark_dates: { arc_agi_3: "2026-07-24" },
    },
    {
      ...internalCandidate,
      reasoning_effort: "max",
      benchmarks: { arc_agi_2: 0.904 },
      scores: { ...internalCandidate.scores, intelligence_score: 90 },
    },
  ],
  null,
);
assert.deepEqual(
  reasoningEffortModels.map((model) => model.reasoning_effort),
  ["max", "high"],
  "the dashboard payload should retain separately scored reasoning-effort variants",
);
const reasoningVariantPayload = minimalModelAtlasPayload({
  fetchedAt: 123,
  models: reasoningEffortModels,
});
const combinedObservation = {
  model_id: internalCandidate.id,
  model: internalCandidate.name!,
  base_model: internalCandidate.name!,
  reasoning_effort: null,
  canonical_value: 0.92,
  observed_at: "2026-09-30",
  metadata: {
    fusion_collapsed: true,
    cost: 2,
    seconds_per_task: 30,
    tokens_per_task: 1000,
    output_tokens_per_task: 800,
    source_a_url: "https://example.com/ingestion-only",
    fusion_output_tokens_per_task_accounting_compatible: true,
  },
} satisfies BenchmarkObservationEvidenceRow;
// Combined rows reach the payload as whole crosswalk rows carrying bookkeeping outside the evidence row type.
const crosswalkObservation = {
  ...combinedObservation,
  benchmark_key: "arc_agi_2",
  source_url: "https://example.com/leaderboard",
  model_creator: "Provider",
  rank: 3,
  seconds_per_task: null,
  output_tokens_per_task: 800,
};
const observationPayload: ModelAtlasPayload = {
  ...reasoningVariantPayload,
  benchmark_observations: {
    arc_agi_2: [
      crosswalkObservation,
      {
        ...combinedObservation,
        reasoning_effort: "max",
        canonical_value: 1,
        observed_at: "2026-10-01",
        metadata: { observation_role: "component", source_b_url: "https://example.com/component" },
      },
    ],
  },
};
const dashboardProjection = dashboardJsonPayload(observationPayload);
assert.deepEqual(dashboardProjection.models, observationPayload.models);
assert.deepEqual(
  compactModelVariants(dashboardProjection.models, dashboardProjection.benchmark_observations),
  compactModelVariants(observationPayload.models, observationPayload.benchmark_observations),
  "Removing ingestion diagnostics must preserve collapsed combined rows, resources, dates, and component exclusions",
);
assert.deepEqual(
  dashboardProjection.benchmark_observations!.arc_agi_2!.map((row) => row.metadata),
  [
    {
      fusion_collapsed: true,
      cost: 2,
      seconds_per_task: 30,
      tokens_per_task: 1000,
      output_tokens_per_task: 800,
    },
    { observation_role: "component" },
  ],
);
assert.deepEqual(
  Object.keys(
    JSON.parse(JSON.stringify(dashboardProjection.benchmark_observations!.arc_agi_2![0])),
  ),
  [
    "model_id",
    "model",
    "base_model",
    "reasoning_effort",
    "canonical_value",
    "observed_at",
    "metadata",
  ],
  "Dashboard rows publish only declared evidence fields",
);
assert.equal(
  combinedObservation.metadata.source_a_url,
  "https://example.com/ingestion-only",
  "Dashboard projection must not mutate the source observation",
);
const embeddedLogo = "data:image/png;base64,AAAA";
const logoPayload = minimalModelAtlasPayload({
  fetchedAt: 1,
  models: [
    {
      ...minimalModelAtlasModel({ id: "openai/icon-file-model", name: "Icon File Model" }),
      provider: "openai",
      logo: embeddedLogo,
    },
    {
      ...minimalModelAtlasModel({ id: "unlisted-lab/embedded-model", name: "Embedded Model" }),
      provider: "unlisted-lab",
      logo: embeddedLogo,
    },
    {
      ...minimalModelAtlasModel({ id: "unlisted-lab/no-logo-model", name: "No Logo Model" }),
      provider: "unlisted-lab",
    },
  ],
});
logoPayload.metadata = {
  ...logoPayload.metadata,
  source_health: { generated_at_epoch_seconds: 1, sources: {} },
  benchmark_update_health: {},
};
const publicDashboard = publicJsonPayload(logoPayload, { kind: "dashboard" });
assert.deepEqual(
  publicDashboard.models.map((model) => model.logo),
  ["/provider-icons/openai.svg", embeddedLogo, ""],
  "The dashboard view names a provider's icon file by URL and keeps the embedded image only where the app serves no icon file",
);
assert.deepEqual(
  publicJsonPayload(logoPayload, { kind: "dashboard" }, "https://atlas.test").models.map(
    (model) => model.logo,
  ),
  ["https://atlas.test/provider-icons/openai.svg", embeddedLogo, ""],
  "Given the site's address, the dashboard view returns an icon URL a caller on another host can load",
);
assert.equal(
  logoPayload.models[0]!.logo,
  embeddedLogo,
  "Dashboard projection must not mutate the source model",
);
assert.deepEqual(
  Object.keys(publicDashboard.metadata),
  ["available_metrics", "scoring", "benchmark_update_health"],
  "The dashboard feed keeps the benchmark health its tooltips read and drops source health, which no dashboard view reads",
);
assert.deepEqual(
  [
    scoreJsonPayload(reasoningVariantPayload, "models").scores.length,
    coreJsonPayload(reasoningVariantPayload, "models", reasoningVariantPayload.models).models
      .length,
  ],
  [1, 1],
  "compact public views should keep one representative variant per model",
);
assert.equal(
  scoreJsonPayload(reasoningVariantPayload, "models").scores[0]?.score.intelligence,
  90,
  "collapsed public views should use the strongest variant for each model",
);
const persistentVariantPayload = minimalModelAtlasPayload({
  fetchedAt: 123,
  models: [
    ...reasoningEffortModels,
    {
      ...reasoningEffortModels[0]!,
      reasoning_effort: "persistent",
      scores: { ...reasoningEffortModels[0]!.scores, intelligence_score: 95 },
    },
  ],
});
assert.equal(
  scoreJsonPayload(persistentVariantPayload, "models").scores[0]?.score.intelligence,
  90,
  "a model's default row is its strongest effort from low through max, even when a setting outside them scores higher",
);
assert.deepEqual(
  ["arc_agi_2", "arc_agi_3"].map(
    (key) =>
      benchmarkJsonPayload(withPortfolio(reasoningVariantPayload, ["arc_agi_2", "arc_agi_3"]), key)
        ?.results[0]?.value,
  ),
  [0.904, 0.3016],
  "A benchmark slice reads the leaderboard row, which fills a field its strongest effort lacks from another effort",
);
assert.deepEqual(
  modelJsonPayload(reasoningVariantPayload, "provider/internal-candidate")?.efforts.map(
    (model) => model.reasoning_effort,
  ),
  ["max", "high"],
  "the model slice should expose every reasoning-effort variant, strongest first",
);
assert.deepEqual(
  scoreJsonPayload(reasoningVariantPayload, "variants").scores.map((row) => [
    row.id,
    row.reasoning_effort,
    row.rank,
  ]),
  [
    ["provider/internal-candidate", "max", 1],
    ["provider/internal-candidate", "high", 2],
  ],
  "The variants display ranks every reasoning effort, as the dashboard's Variants view does",
);
const incompleteModel = publicModelFromCandidate({
  ...internalCandidate,
  id: "provider/recent-preview",
  name: "Recent Preview",
  cost: null,
  context_window: null,
  scores: { intelligence_score: 95, agentic_score: 85, speed_score: null, value_score: null },
  component_scores: {
    intelligence_score: 95,
    agentic_score: 85,
  },
});
const incompletePayload = minimalModelAtlasPayload({
  fetchedAt: 123,
  models: [reasoningEffortModels[0]!, incompleteModel!],
});
assert.deepEqual(
  [
    scoreJsonPayload(incompletePayload, "models").scores.length,
    coreJsonPayload(incompletePayload, "models", incompletePayload.models).models.length,
  ],
  [2, 2],
  "compact public views include models with missing specifications",
);
assert.deepEqual(
  scoreJsonPayload(incompletePayload, "models").scores.map((model) => [model.id, model.rank]),
  [
    ["provider/recent-preview", 1],
    ["provider/internal-candidate", 2],
  ],
  "models with missing specifications consume numeric ranks in score-relative order",
);
assert.deepEqual(
  coreJsonPayload(incompletePayload, "models", incompletePayload.models).models.map((model) => [
    model.id,
    model.rank,
  ]),
  [
    ["provider/recent-preview", 1],
    ["provider/internal-candidate", 2],
  ],
  "core rows should expose the same rank contract",
);
assert.equal(
  "preview" in modelJsonPayload(incompletePayload, "provider/recent-preview")!.efforts[0]!,
  false,
  "the model slice does not expose a preview marker",
);
const sourceOnlyEffortPayload = minimalModelAtlasPayload({
  fetchedAt: 124,
  models: [
    {
      ...minimalModelAtlasModel({
        id: "provider/source-only",
        name: "Source Only",
      }),
      reasoning_effort: "max",
    },
  ],
  benchmarkObservations: {
    arc_agi_3: [
      {
        model_id: "provider/source-only",
        model: "Source Only",
        base_model: "Source Only",
        canonical_value: 0.0152,
        reasoning_effort: "high",
        cost: 10_000,
        observed_at: "2026-08-07",
      },
    ],
  },
});
assert.equal(
  benchmarkJsonPayload(withPortfolio(sourceOnlyEffortPayload, ["arc_agi_3"]), "arc_agi_3")
    ?.results[0]?.value,
  0.0152,
  "the benchmark slice should surface one source-only effort observation",
);
assert.equal(
  modelJsonPayload(sourceOnlyEffortPayload, "provider/source-only")?.efforts[0]?.benchmarks
    ?.arc_agi_3,
  undefined,
  "the model slice should keep source-only observations out of raw benchmark fields",
);

const valsBenchmarkPayload = benchmarkJsonPayload(
  withPortfolio(
    minimalModelAtlasPayload({
      fetchedAt: 124,
      models: [
        {
          ...minimalModelAtlasModel({
            id: "provider/vals-model",
            name: "Vals Model",
          }),
          benchmarks: { code_migration: 0.62 },
        },
      ],
    }),
    ["code_migration"],
  ),
  "code_migration",
);
assert.equal(
  valsBenchmarkPayload?.results[0]?.value,
  0.62,
  "the benchmark slice should expose admitted Vals benchmark fields",
);

const fullPayload = minimalModelAtlasPayload({
  fetchedAt: 123,
  models: [
    {
      ...minimalModelAtlasModel({
        id: "provider/model",
        name: "Model",
      }),
      cost: {
        input: 1,
        output: 2,
        cache_read: 0.5,
        cache_write: 1.5,
        blended_price: 1.8,
        weighted_input: 0.4,
        weighted_output: 3.2,
        weighted_cache_read: 0.04,
      },
      intelligence: {
        intelligence_index: 80,
        gpqa: 0.9,
      },
      task_metrics: {
        artificial_analysis: {
          cost: 1.25,
          seconds: 2,
          output_tokens: 3,
        },
        frontier_code: {
          cost: 3,
          seconds: 4,
          output_tokens: 5,
        },
      },
      benchmarks: {
        gpqa: 0.9,
        frontier_code: 0.6,
      },
      benchmark_dates: {
        gpqa: "2026-07-30",
        frontier_code: "2026-07-31",
      },
    },
  ],
});
fullPayload.metadata.scoring.selected_benchmark_keys = ["gpqa", "frontier_code"];
fullPayload.metadata.scoring.benchmark_portfolio = {
  gpqa: {
    group: "baseline",
    dimensionLoadings: { intelligence: 1, agentic: 0 },
  },
  frontier_code: {
    group: "frontier",
    dimensionLoadings: { intelligence: 0, agentic: 1 },
  },
};
const scorePayload = scoreJsonPayload(fullPayload, "models");
const scoreModel = scorePayload.scores[0];
const corePayload = coreJsonPayload(fullPayload, "models", fullPayload.models);
const coreModel = corePayload.models[0];
const modelPayload = modelJsonPayload(fullPayload, "provider/model")!;
const fullJsonModel = modelPayload.efforts[0];
const methodology = scorePayload.methodology;
assert.ok(typeof methodology === "string" && methodology.length > 0);

assert.equal(
  "frontier_code" in modelPayload,
  false,
  "the model slice should not expose raw FrontierCode source rows",
);
assert.equal(modelJsonPayload(fullPayload, "provider/missing"), null);
assert.equal(scorePayload.schema, "model_atlas.score");
assert.equal(scorePayload.score_scale, "relative_0_100");

assert.deepEqual(scoreModel, {
  rank: 1,
  id: "provider/model",
  name: "Model",
  provider: null,
  reasoning_effort: null,
  score: {
    intelligence: 0,
    agentic: 0,
    speed: 0,
    value: null,
  },
  confidence: {
    speed: 1,
    value: 1,
  },
});

assert.equal(corePayload.schema, "model_atlas.core");
assert.deepEqual(corePayload.score_scale, scorePayload.score_scale);
assert.equal(corePayload.methodology, methodology);
assert.deepEqual(corePayload.columns, [
  "rank",
  "id",
  "name",
  "provider",
  "reasoning_effort",
  "release_date",
  "input_modalities",
  "output_modalities",
  "open_weights",
  "intelligence_score",
  "agentic_score",
  "speed_score",
  "speed_confidence",
  "value_score",
  "value_confidence",
  "task_cost_ratio",
  "task_time_ratio",
  "total_token_ratio",
  "blended_price",
  "context_window_tokens",
  "input_price_per_million_tokens",
  "cache_read_price_per_million_tokens",
  "output_price_per_million_tokens",
  "throughput_tokens_per_second_median",
  "latency_seconds_median",
  "e2e_latency_seconds_median",
]);
assert.deepEqual(Object.keys(coreModel ?? {}), corePayload.columns);
assert.equal(coreModel?.rank, 1);
assert.equal(coreModel?.id, "provider/model");
assert.equal(coreModel?.input_price_per_million_tokens, 0.4);
assert.equal(coreModel?.output_price_per_million_tokens, 3.2);
assert.equal(coreModel?.cache_read_price_per_million_tokens, 0.04);
assert.equal(coreModel?.blended_price, 1.8);
assert.equal("benchmarks" in (coreModel ?? {}), false);
assert.equal("task_metrics" in (coreModel ?? {}), false);
assert.equal("logo" in (coreModel ?? {}), false);
assert.equal("attachment" in (coreModel ?? {}), false);
assert.equal("reasoning" in (coreModel ?? {}), false);
assert.equal("logo" in (fullJsonModel ?? {}), false);
assert.equal("attachment" in (fullJsonModel ?? {}), false);
assert.equal("reasoning" in (fullJsonModel ?? {}), false);
assert.deepEqual(fullJsonModel?.confidence, {
  intelligence: 1,
  agentic: 1,
  speed: 1,
  value: 1,
});
assert.equal(fullJsonModel?.reasoning_effort, null);
assert.equal(fullJsonModel?.benchmarks?.frontier_code, 0.6);
assert.deepEqual(fullJsonModel?.task_metrics?.frontier_code, {
  cost: 3,
  seconds: 4,
  output_tokens: 5,
});
assert.deepEqual(Object.keys(fullJsonModel?.scores ?? {}), [
  "intelligence_score",
  "agentic_score",
  "speed_score",
  "value_score",
]);
assert.deepEqual(
  benchmarkIndexJsonPayload(fullPayload).benchmarks,
  [{ key: "frontier_code", name: BENCHMARK_LABELS.frontier_code, class: "frontier" }],
  "The benchmark index lists the snapshot's portfolio benchmarks that the catalog defines, so the fixture's gpqa entry is left out",
);
assert.deepEqual(benchmarkJsonPayload(fullPayload, "frontier_code"), {
  schema: "model_atlas.benchmark",
  fetched_at_epoch_seconds: 123,
  key: "frontier_code",
  name: BENCHMARK_LABELS.frontier_code,
  class: "frontier",
  version: null,
  format: BENCHMARK_COLUMNS.frontier_code.format,
  results: [
    {
      id: "provider/model",
      name: "Model",
      provider: null,
      value: 0.6,
      date: "2026-07-31",
      leaderboard_rank: 1,
    },
  ],
});
assert.equal(
  benchmarkJsonPayload(fullPayload, "hle"),
  null,
  "A benchmark outside the snapshot's portfolio has no slice",
);

const tiedPayload = minimalModelAtlasPayload({
  fetchedAt: 123,
  models: [
    rankedModel("provider/first", "First", 100),
    rankedModel("provider/second-a", "Second A", 90),
    rankedModel("provider/second-b", "Second B", 90),
    rankedModel("provider/fourth", "Fourth", 80),
  ],
});
assert.deepEqual(
  scoreJsonPayload(tiedPayload, "models").scores.map((model) => model.rank),
  [1, 2, 2, 4],
  "score JSON should use tied competition ranks",
);
assert.deepEqual(
  coreJsonPayload(tiedPayload, "models", tiedPayload.models).models.map((model) => model.rank),
  [1, 2, 2, 4],
  "core JSON should use tied competition ranks",
);

// The API reports the leaderboard's own resource ratios: each amount over its benchmark's median.
const ratioPayload = minimalModelAtlasPayload({
  fetchedAt: 123,
  models: [
    resourceModel("provider/frugal", "Frugal", 90, 2),
    resourceModel("provider/typical", "Typical", 80, 4),
    resourceModel("provider/costly", "Costly", 70, 8),
  ],
});
ratioPayload.metadata.scoring.benchmark_portfolio = {
  hle: {
    group: "frontier",
    dimensionLoadings: { intelligence: 1, agentic: 0 },
    resourcePolicy: { source: "benchmark", unit: "per_task", tokenMeasure: "tokens" },
  },
};
const coreRatios = coreJsonPayload(ratioPayload, "models", ratioPayload.models).models.map(
  ({ task_cost_ratio, task_time_ratio, total_token_ratio }) => [
    task_cost_ratio,
    task_time_ratio,
    total_token_ratio,
  ],
);
assert.deepEqual(coreRatios, [
  [0.5, 0.5, 0.5],
  [1, 1, 1],
  [2, 2, 2],
]);
assert.deepEqual(
  leaderboardRows(ratioPayload, false).map(({ resourceRatios: { cost, time, tokens } }) => [
    cost.ratio,
    time.ratio,
    tokens.ratio,
  ]),
  coreRatios,
  "core ratios should match the leaderboard's",
);
assert.deepEqual(modelJsonPayload(ratioPayload, "provider/frugal")?.efforts[0]?.resource_ratios, {
  cost: { ratio: 0.5, benchmark_count: 1, source_count: 1 },
  time: { ratio: 0.5, benchmark_count: 1, source_count: 1 },
  tokens: { ratio: 0.5, benchmark_count: 1, source_count: 1 },
});

assert.equal(destination("/", { accept: "*/*" }), "/api/llm-stats");
assert.equal(destination("/", {}), "/api/llm-stats");
assert.equal(
  destination("/core", { accept: "application/json" }),
  "app",
  "Only the root answers JSON; every slice lives under /api/llm-stats",
);
assert.equal(destination("/", { accept: "text/html,application/xhtml+xml,*/*;q=0.8" }), "app");
assert.equal(
  destination("/", { accept: "*/*", rsc: "1", "next-url": "/methodology" }),
  "app",
  "The app router's own route fetch must receive the route payload, or returning to the leaderboard reloads the page",
);
assert.equal(
  destination("/", { accept: "*/*", "sec-fetch-site": "same-origin" }),
  "/api/llm-stats",
  "A script on the site's own origin gets JSON, like any other client",
);
assert.equal(destination("/", { accept: "*/*", "sec-fetch-site": "cross-site" }), "/api/llm-stats");
assert.equal(destination("/methodology", { accept: "*/*" }), "app");

function rankedModel(id: string, name: string, intelligenceScore: number) {
  const model = minimalModelAtlasModel({ id, name });
  return {
    ...model,
    scores: {
      ...model.scores,
      intelligence_score: intelligenceScore,
    },
  };
}

function resourceModel(id: string, name: string, intelligenceScore: number, amount: number) {
  return {
    ...rankedModel(id, name, intelligenceScore),
    benchmarks: { hle: intelligenceScore / 100 },
    task_metrics: { hle: { cost: amount, seconds: amount, tokens: amount } },
  };
}

/** Name where the proxy sends a request: the rewritten API path, or `app` for the unchanged route. */
function destination(path: string, headers: Record<string, string>): string {
  const response = proxy(new NextRequest(`https://model-atlas.test${path}`, { headers }));
  const rewrite = response.headers.get("x-middleware-rewrite");
  if (rewrite != null) {
    const url = new URL(rewrite);
    return `${url.pathname}${url.search}`;
  }
  return response.headers.get("x-middleware-next") === "1" ? "app" : "unknown";
}

/** Put benchmarks in a fixture's portfolio, which starts empty, so the benchmark slice serves them. */
function withPortfolio(payload: ModelAtlasPayload, keys: readonly string[]): ModelAtlasPayload {
  return {
    ...payload,
    metadata: {
      ...payload.metadata,
      scoring: {
        ...payload.metadata.scoring,
        benchmark_portfolio: Object.fromEntries(
          keys.map((key) => [
            key,
            {
              group: "frontier",
              dimensionLoadings: { intelligence: 1, agentic: 0 },
            },
          ]),
        ),
      },
    },
  };
}
