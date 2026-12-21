/** Exercises Artificial Analysis leaderboard projection and scoring inputs. */

import assert from "node:assert/strict";
import { createCipheriv, createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";

import { ARTIFICIAL_ANALYSIS_INDEX_COMPONENTS } from "../src/model-atlas/benchmarks/index-policy";
import { buildQualityScoringContext } from "../src/model-atlas/pipeline/scores";
import { processAa3dRows } from "../src/model-atlas/sources/artificial-analysis/aa-3d";
import {
  ARTIFICIAL_ANALYSIS_LEADERBOARD_COLUMNS,
  getArtificialAnalysisLeaderboardRawStats,
  processArtificialAnalysisLeaderboardRows,
} from "../src/model-atlas/sources/artificial-analysis/leaderboard";
import {
  cleanArtificialAnalysisModelName,
  parseArtificialAnalysisReasoningEffort,
} from "../src/model-atlas/sources/artificial-analysis/model-labels";
import {
  getArtificialAnalysisEvaluationModels,
  getArtificialAnalysisPage,
} from "../src/model-atlas/sources/artificial-analysis/page-data";
import { scoreAlone } from "./model-atlas-fixtures";

function assertDeepEqual(actual: unknown, expected: unknown): void {
  const actualJson = stableJson(actual);
  const expectedJson = stableJson(expected);
  if (actualJson !== expectedJson) {
    throw new Error(`Expected ${expectedJson}, got ${actualJson}`);
  }
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJson(item)).join(",")}]`;
  }
  if (value != null && typeof value === "object") {
    return `{${Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

const rows = processArtificialAnalysisLeaderboardRows(
  [
    {
      slug: "alpha",
      name: "Alpha",
      creator: { name: "Acme", slug: "acme" },
      intelligenceIndex: 70,
      price1mInputTokens: 10,
      price1mOutputTokens: 50,
      cacheHitPrice: 1,
      cacheWritePrice: 12.5,
      isReasoning: true,
      headline: { outputSpeed: 59, timeToFirstToken: 94 },
      endToEndResponseTime: { total: 103 },
    },
    {
      slug: "beta",
      name: "Beta",
      creator: { name: "Acme", slug: "acme" },
      intelligenceIndex: 65,
    },
    {
      slug: "gamma",
      name: "Gamma",
      creator: { name: "Acme", slug: "acme" },
      intelligenceIndex: 60,
    },
  ],
  [...ARTIFICIAL_ANALYSIS_LEADERBOARD_COLUMNS],
);

assertDeepEqual(rows[0]?.name, "Alpha");
assertDeepEqual(rows[0]?.cost, { input: 10, output: 50, cache_read: 1, cache_write: 12.5 });
assertDeepEqual(rows[1]?.cost, { input: null, output: null, cache_read: null, cache_write: null });
assertDeepEqual(rows[0]?.reasoning, true);
assertDeepEqual(rows[1]?.reasoning, null);
assertDeepEqual(rows[0]?.median_speed, 59);
assertDeepEqual(rows[0]?.median_time, 94);
assertDeepEqual(rows[0]?.median_end_to_end_response_time, 103);
assertDeepEqual(
  processArtificialAnalysisLeaderboardRows(
    [
      { model_id: "acme/beta", intelligenceIndex: 65 },
      { model_id: "acme/alpha", intelligenceIndex: 70 },
    ],
    ["model_id"],
  ),
  [{ model_id: "acme/alpha" }, { model_id: "acme/beta" }],
);
assertDeepEqual(
  processArtificialAnalysisLeaderboardRows(
    [
      {
        slug: "structured-effort",
        name: "Structured Effort (max)",
        effort: { slug: "high" },
        creator: { name: "Test", slug: "test" },
        intelligenceIndex: 60,
      },
      {
        slug: "gpt-5-5",
        name: "GPT-5.5 (xhigh)",
        creator: { name: "OpenAI", slug: "openai" },
        intelligenceIndex: 55,
      },
      {
        slug: "claude-opus-4-7",
        name: "Claude Opus 4.7 (Non-reasoning, high)",
        creator: { name: "Anthropic", slug: "anthropic" },
        intelligenceIndex: 43,
      },
      {
        slug: "gemini-3-5-flash",
        name: "Gemini 3.5 Flash (high)",
        shortName: "Gemini 3.5 Flash",
        creator: { name: "Google", slug: "google" },
        intelligenceIndex: 52,
      },
    ],
    ["model_id", "name", "reasoning_effort"],
  ),
  [
    {
      model_id: "test/structured-effort",
      name: "Structured Effort (max)",
      reasoning_effort: "high",
    },
    {
      model_id: "openai/gpt-5-5",
      name: "GPT-5.5 (xhigh)",
      reasoning_effort: "xhigh",
    },
    {
      model_id: "google/gemini-3-5-flash",
      name: "Gemini 3.5 Flash",
      reasoning_effort: "high",
    },
    {
      model_id: "anthropic/claude-opus-4-7",
      name: "Claude Opus 4.7 (Non-reasoning, high)",
      reasoning_effort: "none",
    },
  ],
);
assertDeepEqual(
  processArtificialAnalysisLeaderboardRows(
    [
      {
        slug: "claude-fable-5",
        model_url: "https://artificialanalysis.ai/models/anthropic/claude-fable-5",
        name: "Claude Fable 5 (Adaptive Reasoning, Max Effort, Opus 4.8 Fallback)",
        creator: { name: "Anthropic", slug: "anthropic" },
        intelligenceIndex: 64.9,
      },
    ],
    ["model_id", "name"],
  ),
  [
    {
      model_id: "anthropic/claude-fable-5",
      name: "Claude Fable 5",
    },
  ],
);
const recordedComponents = Object.keys(ARTIFICIAL_ANALYSIS_INDEX_COMPONENTS);
const indexedRow = {
  model_id: "anthropic/claude-fable-5",
  model_url: "https://artificialanalysis.ai/models/anthropic/claude-fable-5",
  name: "Claude Fable 5",
  creator: { name: "Anthropic", slug: "anthropic" },
  intelligenceIndex: 64.9,
  intelligenceIndexComponents: recordedComponents,
  intelligenceIndexCostPerTask: {
    cost: {
      total: 1.5,
    },
  },
  intelligenceIndexTimePerTask: 120,
  intelligenceIndexOutputTokensPerTask: {
    output: 42_000,
  },
};
// A row listing another basket than the recorded one still scores its index and per-task resources.
for (const intelligenceIndexComponents of [
  recordedComponents,
  [...recordedComponents.slice(1), "scicode"],
]) {
  assertDeepEqual(
    processArtificialAnalysisLeaderboardRows(
      [{ ...indexedRow, intelligenceIndexComponents }],
      ["model_id", "intelligence", "intelligence_index_cost"],
    ),
    [
      {
        model_id: "anthropic/claude-fable-5",
        intelligence: {
          intelligence_index: 64.9,
          omniscience_index: null,
        },
        intelligence_index_cost: {
          cost_per_task: 1.5,
          seconds_per_task: 120,
          output_tokens_per_task: 42000,
        },
      },
    ],
  );
}
assertDeepEqual(
  cleanArtificialAnalysisModelName(
    "Claude Fable 5 (Adaptive Reasoning, Max Effort, Opus 4.8 Fallback)",
  ),
  "Claude Fable 5",
);
assertDeepEqual(
  cleanArtificialAnalysisModelName("Claude Fable 5 (with fallback)"),
  "Claude Fable 5",
);
assertDeepEqual(
  parseArtificialAnalysisReasoningEffort(
    "Claude Fable 5 (Adaptive Reasoning, Max Effort, Opus 4.8 Fallback)",
  ),
  "max",
);
assertDeepEqual(
  parseArtificialAnalysisReasoningEffort(
    "Claude Opus 4.6 (Non-reasoning, High Effort)",
    "Claude Opus 4.6 (high)",
  ),
  null,
);
assertDeepEqual(
  parseArtificialAnalysisReasoningEffort("Gemini 3.5 Flash (high)", "Gemini 3.5 Flash"),
  "high",
);
assertDeepEqual(parseArtificialAnalysisReasoningEffort("Example (No reasoning)"), "none");
assertDeepEqual(parseArtificialAnalysisReasoningEffort("Qwen3.8 Max"), null);
assertDeepEqual(parseArtificialAnalysisReasoningEffort("Gemini 3.5 Flash (minimal)"), "minimal");
const aa3dUrl = "https://artificialanalysis.ai/evaluations/aa-3d";
const aa3dModels = [
  {
    slug: "gpt-6-astra",
    shortName: "GPT-6 Astra (max)",
    score: 1164.1,
    lower95ci: 1115,
    upper95ci: 1213,
    evalCost: { total: 102 },
    evalTimePerTask: 1800,
    tokenCounts: { inputTokens: 5100, answerTokens: 510, reasoningTokens: 1020 },
  },
  {
    slug: "claude-opus-5-5",
    shortName: "Claude Opus 5.5 (max with fallback)",
    score: 1196.4,
  },
];
// Totals divide by version 2's 51 task runs, while the time already is per task.
assertDeepEqual(processAa3dRows(aa3dModels, "2", aa3dUrl), [
  {
    benchmark_key: "aa_3d",
    source_url: aa3dUrl,
    model_id: "claude-opus-5-5",
    model: "Claude Opus 5.5",
    base_model: "Claude Opus 5.5",
    reasoning_effort: "max",
    model_creator: null,
    rank: 1,
    canonical_value: 1196.4,
    cost: null,
    tokens_per_task: null,
    observed_at: null,
    metadata: {
      benchmark_version: "2",
      score_standard_error: null,
      seconds_per_task: null,
      input_tokens_per_task: null,
      output_tokens_per_task: null,
    },
  },
  {
    benchmark_key: "aa_3d",
    source_url: aa3dUrl,
    model_id: "gpt-6-astra",
    model: "GPT-6 Astra (max)",
    base_model: "GPT-6 Astra",
    reasoning_effort: "max",
    model_creator: null,
    rank: 2,
    canonical_value: 1164.1,
    cost: 2,
    tokens_per_task: 130,
    observed_at: null,
    metadata: {
      benchmark_version: "2",
      score_standard_error: 25,
      seconds_per_task: 1800,
      input_tokens_per_task: 100,
      output_tokens_per_task: 30,
    },
  },
]);
// The run count belongs to one version, so another version keeps its ratings without resources.
assertDeepEqual(
  processAa3dRows(aa3dModels, "3", aa3dUrl).map((row) => [
    row.canonical_value,
    row.cost ?? null,
    row.metadata.seconds_per_task ?? null,
  ]),
  [
    [1196.4, null, null],
    [1164.1, null, null],
  ],
);

const scoringRows = [
  {
    benchmarks: {
      analyst_agent: 0.4,
      scicode: 0.4,
      terminal_bench: 0.4,
      briefcase: 0.1,
    },
  },
  {
    benchmarks: {
      briefcase: 0.3,
      analyst_agent: 0.6,
      scicode: 0.6,
      terminal_bench: 0.6,
    },
  },
  {
    benchmarks: {
      briefcase: 0.5,
      analyst_agent: 0.8,
      scicode: 0.8,
      terminal_bench: 0.8,
    },
  },
  {
    benchmarks: {
      analyst_agent: 0.7,
      scicode: 0.7,
      terminal_bench: 0.7,
    },
  },
];
const scoringConfig = {
  agenticTokenModifierCap: 0.15,
  intelligenceBenchmarkKeys: [],
  intelligenceBenchmarkDisplayKeys: [],
  agenticBenchmarkKeys: ["briefcase", "analyst_agent", "scicode", "terminal_bench"],
  agenticBenchmarkDisplayKeys: ["briefcase", "analyst_agent", "scicode", "terminal_bench"],
  previewAdditionalIntelligenceBenchmarkKeys: [],
  benchmarkPortfolio: {
    scicode: {
      group: "baseline",
      dimensionLoadings: { intelligence: 0.8, agentic: 0.2 },
    },
    terminal_bench: {
      group: "frontier",
      dimensionLoadings: { intelligence: 0, agentic: 1 },
    },
    analyst_agent: {
      group: "frontier",
      dimensionLoadings: { intelligence: 0.6, agentic: 0.4 },
    },
    briefcase: {
      group: "frontier",
      dimensionLoadings: { intelligence: 0.45, agentic: 0.55 },
    },
  },
  qualityCoverage: {
    intelligence: { floor: 0, full: 1 },
    agentic: { floor: 0, full: 1 },
  },
  qualityRetention: { floor: 0, full: 1 },
  qualityCoverageMinimumRetention: 1,
  directBenchmarkWeightMultiplier: 1,
  pairwiseIntelligenceWeight: 0,
  intelligenceGroupWeights: { frontier: 0.8, baseline: 0.2 },
} as const;
const qualityScoringContext = buildQualityScoringContext(scoringRows, scoringConfig);
const componentScoresWithMissingApex = scoreAlone(
  scoringRows[3] ?? {},
  scoringConfig,
  qualityScoringContext,
).componentScores;
assert.ok(
  componentScoresWithMissingApex.agentic_score != null &&
    componentScoresWithMissingApex.agentic_score > 70 &&
    componentScoresWithMissingApex.agentic_score < 75,
);
assert.equal(componentScoresWithMissingApex.intelligence_score, null);

// The leaderboard preview omits index resources, so the model page's complete dataset must supply them.
const richModels = [
  {
    slug: "example-max",
    name: "Example (max)",
    creator: { name: "Example Lab", slug: "example-lab" },
    intelligenceIndex: 50,
    intelligenceIndexCostPerTask: {
      cost: { total: 5.98 },
      evaluations: recordedComponents.map((slug) => ({ slug })),
    },
    intelligenceIndexTimePerTask: 799,
    intelligenceIndexOutputTokensPerTask: { output: 119_166 },
  },
  {
    slug: "older-model",
    name: "Older Model",
    creator: { name: "Example Lab", slug: "example-lab" },
    deprecated: true,
    intelligenceIndex: 30,
    intelligenceIndexCostPerTask: {
      cost: { total: 0.72 },
      evaluations: recordedComponents.map((slug) => ({ slug })),
    },
  },
];
const flight = (value: unknown) =>
  `<script>self.__next_f.push([1,${JSON.stringify(JSON.stringify(value))}])</script>`;
const dataKey = Buffer.alloc(32, 7);
const cipher = createCipheriv(
  "aes-256-gcm",
  dataKey,
  createHash("sha256").update(dataKey).digest().subarray(0, 12),
);
const encryptedModels = Buffer.concat([
  cipher.update(gzipSync(JSON.stringify({ models: richModels }))),
  cipher.final(),
  cipher.getAuthTag(),
]);
let dataUnavailable = false;
const modelServer = createServer((request, response) => {
  if (request.url === "/leaderboards/models") {
    response.end(
      flight({
        headlineIndexes: [
          { index: "intelligence", href: "/evaluations/artificial-analysis-intelligence-index" },
        ],
        generalEvaluations: [
          {
            name: "Artificial Analysis Intelligence Index v5.0",
            shortName: "Artificial Analysis Intelligence Index",
            href: "/evaluations/artificial-analysis-intelligence-index",
          },
        ],
        models: [
          {
            ...richModels[0],
            id: "0b7c5e1a",
            slug: undefined,
            release: { slug: "example-max", name: "Example" },
            intelligenceIndexCostPerTask: 5.98,
            intelligenceIndexTimePerTask: undefined,
            intelligenceIndexOutputTokensPerTask: undefined,
          },
        ],
      }),
    );
  } else if (request.url === "/leaderboards/unversioned") {
    response.end(flight({ models: [richModels[0]] }));
  } else if (request.url === "/models/example-max") {
    response.end(
      flight({ manifest: { path: "/data/providers" } }) +
        flight({ manifest: { path: "/data/models", key: dataKey.toString("hex") } }),
    );
  } else if (request.url === "/data/providers") {
    response.end(JSON.stringify([{ modelSlug: "example-max", host: { name: "Provider" } }]));
  } else if (request.url === "/data/models" && !dataUnavailable) {
    response.end(encryptedModels);
  } else if (request.url === "/evaluations/in-page") {
    const record = { slug: "scene-max", shortName: "Scene (max)", score: 1100 };
    response.end(flight({ models: [record] }) + flight({ board: [record] }));
  } else if (request.url === "/api/evaluations/scene/models") {
    response.end(JSON.stringify([{ slug: "scene-max", shortName: "Scene (max)", score: 1100 }]));
  } else if (request.url === "/api/evaluations/empty/models") {
    response.end("[]");
  } else if (request.url === "/wrong-origin") {
    response.end(flight({ manifest: { path: "https://example.com/data/models" } }));
  } else {
    response.writeHead(503);
    response.end();
  }
});
await new Promise<void>((resolve) => modelServer.listen(0, "127.0.0.1", resolve));
try {
  const origin = `http://127.0.0.1:${(modelServer.address() as AddressInfo).port}`;
  const raw = await getArtificialAnalysisLeaderboardRawStats({
    url: `${origin}/leaderboards/models`,
  });
  assert.deepEqual(
    raw.data,
    richModels.map((row) => ({
      ...row,
      intelligenceIndexVersion: "5.0",
      intelligenceIndexComponents: recordedComponents,
    })),
  );
  assert.ok(raw.fetched_at_epoch_seconds);
  const projected = processArtificialAnalysisLeaderboardRows(raw.data, ["intelligence_index_cost"]);
  assert.equal(
    (projected[0]!.intelligence_index_cost as Record<string, unknown>).seconds_per_task,
    799,
  );
  assert.equal(
    (projected[0]!.intelligence_index_cost as Record<string, unknown>).output_tokens_per_task,
    119_166,
  );
  assert.equal(
    (projected[1]!.intelligence_index_cost as Record<string, unknown>).cost_per_task,
    0.72,
  );
  await assert.rejects(getArtificialAnalysisPage(`${origin}/wrong-origin`), /origin/);
  assert.deepEqual(
    await getArtificialAnalysisEvaluationModels(`${origin}/evaluations/scene-page`, "scene"),
    [{ slug: "scene-max", shortName: "Scene (max)", score: 1100 }],
  );
  await assert.rejects(
    getArtificialAnalysisEvaluationModels(`${origin}/evaluations/scene-page`, "empty"),
    /Missing complete/,
  );
  // A page's own records are a preview, so a page without a manifest fails.
  await assert.rejects(
    getArtificialAnalysisPage(`${origin}/evaluations/in-page`),
    /Missing complete/,
  );
  // Without the index's published version, the refresh fails and the cache stays in place rather than scoring unversioned values.
  assert.deepEqual(
    await getArtificialAnalysisLeaderboardRawStats({ url: `${origin}/leaderboards/unversioned` }),
    { fetched_at_epoch_seconds: null, data: [] },
  );
  dataUnavailable = true;
  assert.deepEqual(
    await getArtificialAnalysisLeaderboardRawStats({ url: `${origin}/leaderboards/models` }),
    {
      fetched_at_epoch_seconds: null,
      data: [],
    },
  );
} finally {
  await new Promise<void>((resolve, reject) =>
    modelServer.close((error) => (error ? reject(error) : resolve())),
  );
}
