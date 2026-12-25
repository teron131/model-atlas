/** Exercises benchmark CSV, JSON, HTML, matching, eligibility, and domain-owned persistence. */

import assert from "node:assert/strict";

import type { BenchmarkObservationLoader } from "../src/model-atlas/benchmarks/factory";
import {
  type BenchmarkObservationRow,
  buildBenchmarkObservationLookup,
  excludeAmbiguousConfigurations,
  findBenchmarkObservation,
} from "../src/model-atlas/benchmarks/observation";
import {
  BENCHMARK_OBSERVATION_BINDINGS,
  BENCHMARK_OBSERVATION_RAW_TABLE,
  type BenchmarkObservationBinding,
} from "../src/model-atlas/benchmarks/registry";
import { parseModelEffort, parseSlugEffort } from "../src/model-atlas/identity/normalization";
import { buildTaskMetrics } from "../src/model-atlas/pipeline/selection/candidate";
import {
  arcPrizeCacheMatches,
  processArcPrizeLeaderboardJson,
} from "../src/model-atlas/sources/arc-prize";
import { processAutomationBenchModule } from "../src/model-atlas/sources/automation-bench";
import { processCursorBenchPage } from "../src/model-atlas/sources/cursorbench";
import { processEpochCapabilitiesIndexCsv } from "../src/model-atlas/sources/epoch/capabilities-index";
import {
  epochBenchmarkCacheMatches,
  epochBenchmarkObservationRows,
} from "../src/model-atlas/sources/epoch/results";
import { processEpochWeirdMlCsv } from "../src/model-atlas/sources/epoch/weirdml";
import { processGdpxBundle } from "../src/model-atlas/sources/gdpx";
import { processHiggsfieldLeaderboard } from "../src/model-atlas/sources/higgsfield";
import { processMazeBenchLeaderboard } from "../src/model-atlas/sources/mazebench";
import {
  insertBenchmarkObservationRows,
  readBenchmarkObservationRawCache,
} from "../src/model-atlas/sources/observations/cache";
import {
  benchmarkObservationRowKey,
  benchmarkObservationRowKeyFor,
} from "../src/model-atlas/sources/observations/load";
import { parseCsvRecords } from "../src/model-atlas/sources/parsing";
import {
  mergeCachedSourceRows,
  snapshotRows,
  withoutSupersededVersions,
} from "../src/model-atlas/sources/snapshots/policy";
import {
  processSurgeBenchmarkPageHtml,
  processSurgeIntelligenceIndexPageHtml,
} from "../src/model-atlas/sources/surge/results";
import { TERMINAL_BENCH_SCIENCE_VALS_URL } from "../src/model-atlas/sources/terminal-bench-science";
import type { SourceSnapshots } from "../src/model-atlas/sources/types";
import { processValsBenchmarkView } from "../src/model-atlas/sources/vals/results";
import { processValsRsiModule, valsRsiCacheMatches } from "../src/model-atlas/sources/vals/rsi";
import { processVendingBenchModule } from "../src/model-atlas/sources/vending-bench";
import {
  mergeWeirdMlRows,
  processWeirdMlPayload,
  weirdMlCacheMatches,
  weirdMlSourceCacheMatches,
} from "../src/model-atlas/sources/weirdml";
import { SnapshotRowCollector } from "./model-atlas-fixtures";

assert.deepEqual(parseCsvRecords('name,note\r\n"A, B","line 1\nline ""2"""\r\n'), [
  { name: "A, B", note: 'line 1\nline "2"' },
]);

const eci = processEpochCapabilitiesIndexCsv(
  "Model,Display name,eci,eci_ci_low,eci_ci_high,date,Organization,Country (of organization),Model accessibility,Accessibility group,model_versions\n" +
    "gpt-5.6-sol,GPT-5.6 Sol,161.77,159.26,166.01,2026-07-09,OpenAI,US,API,Hosted,v1\n",
  undefined,
  "Model,benchmark_id,benchmark,performance\ngpt-5.6-sol,b1,Zero task,0\ngpt-5.6-sol,b1,Zero task,0.2\ngpt-5.6-sol,b2,Another task,0.8\ngpt-5.6-sol,b3,Missing,\ngpt-5.6-sol,b4,Invalid,NaN\ngpt-5.6-sol-high,b5,Other configuration,1\n",
);
assert.equal(eci[0]?.canonical_value, 161.77);
assert.equal(eci[0]?.observed_at, "2026-07-09");
assert.equal(eci[0]?.metadata.benchmark_count, 2);
assert.deepEqual(eci[0]?.metadata.benchmarks, ["Zero task", "Another task"]);
assert.equal(
  processEpochCapabilitiesIndexCsv("Model,eci\nUnknown,110\n")[0]?.metadata.benchmark_count,
  null,
);

const epochRuns = parseCsvRecords(
  "id_runs,task,model,Best score (across scorers),started_at,Status,task version,id_model_version,Display name,Unique display name,Organization,mean_score,stderr,best_score,original_task_name,Scores\n" +
    "new,FrontierMath-Tier-4-v2-Private,gpt,0.56,2026-07-01T00:00:00Z,Success,2.1.0,gpt-5.6,GPT-5.6 Sol,GPT-5.6 Sol (max),OpenAI,0.561,0.02,0.56,frontiermath,[]\n" +
    'pro,FrontierMath-Tier-4-v2-Private,gpt,0.52,2026-07-02T00:00:00Z,Success,2.1.0,gpt-5.6-sol_promax,GPT-5.6 Sol,"GPT-5.6 Sol (pro, max)",OpenAI,0.52,0.03,0.52,frontiermath,[]\n' +
    "old,FrontierMath-Tier-4-2025-07-01-Private,gpt,0.31,2025-07-01T00:00:00Z,Success,1.0.0,gpt-5.6,GPT-5.6 Sol,GPT-5.6 Sol (max),OpenAI,0.3125,0.02,0.31,frontiermath,[]\n",
);
assert.deepEqual(parseModelEffort("GPT-5.6 Sol (pro, max)"), {
  baseModel: "GPT-5.6 Sol pro",
  reasoningEffort: "max",
});
assert.deepEqual(parseModelEffort("Claude Opus 4.8 (Adaptive/Default)"), {
  baseModel: "Claude Opus 4.8",
  reasoningEffort: "adaptive",
});
assert.deepEqual(parseModelEffort("Claude Opus 5 (Adaptive/High)"), {
  baseModel: "Claude Opus 5",
  reasoningEffort: "high",
});
assert.deepEqual(parseModelEffort("claude-opus-4.5 (high, 16k)"), {
  baseModel: "claude-opus-4.5",
  reasoningEffort: "high",
});
assert.deepEqual(parseModelEffort("Kimi K2.6 (Thinking on)"), {
  baseModel: "Kimi K2.6",
  reasoningEffort: null,
});
assert.deepEqual(
  [
    "Gemini 3.5 Flash-Lite (Minimal reasoning)",
    "Claude Opus 4.5 (no thinking)",
    "GPT 5.4 (No reasoning)",
    "GPT-6 Luna (non-reasoning)",
    "GPT-5.1 (Thinking, High)",
    "MiniMax M3 (thinking)",
  ].map((name) => parseModelEffort(name)),
  [
    { baseModel: "Gemini 3.5 Flash-Lite", reasoningEffort: "minimal" },
    { baseModel: "Claude Opus 4.5", reasoningEffort: "none" },
    { baseModel: "GPT 5.4", reasoningEffort: "none" },
    { baseModel: "GPT-6 Luna", reasoningEffort: "none" },
    { baseModel: "GPT-5.1", reasoningEffort: "high" },
    { baseModel: "MiniMax M3", reasoningEffort: null },
  ],
);
assert.deepEqual(
  ["gpt-5.2-extra-high", "claude-4.8-opus-no-thinking", "qwen3.7-max", "qwen3.8-reasoning-max"].map(
    (slug) => parseSlugEffort(slug),
  ),
  [
    { baseModel: "gpt-5.2", reasoningEffort: "xhigh" },
    { baseModel: "claude-4.8-opus", reasoningEffort: "none" },
    { baseModel: "qwen3.7-max", reasoningEffort: null },
    { baseModel: "qwen3.8-reasoning", reasoningEffort: "max" },
  ],
);
const reasoningOffLookup = buildBenchmarkObservationLookup([
  {
    model_id: null,
    model: "Claude Opus 4.5 (no thinking)",
    base_model: "Claude Opus 4.5",
    reasoning_effort: "none",
    canonical_value: 0.05,
    observed_at: null,
  },
]);
assert.equal(
  findBenchmarkObservation(["Claude Opus 4.5"], null, reasoningOffLookup),
  null,
  "A reasoning-off row never stands in for a model's default variant",
);
assert.equal(
  findBenchmarkObservation(["Claude Opus 4.5"], "none", reasoningOffLookup)?.canonical_value,
  0.05,
);
const frontierMath = epochBenchmarkObservationRows(
  epochRuns,
  "frontiermath_tier_4",
  "FrontierMath-Tier-4-v2-Private",
  { latestTaskVersion: "major" },
);
assert.equal(frontierMath.length, 2);
assert.equal(frontierMath[0]?.canonical_value, 0.561);
assert.equal(frontierMath[0]?.metadata.task_version, "2.1.0");
assert.equal(frontierMath[1]?.base_model, "GPT-5.6 Sol pro");
const epochFrontierMathLookup = buildBenchmarkObservationLookup(frontierMath);
assert.equal(epochFrontierMathLookup.get("gpt-5-6-sol")?.canonical_value, 0.561);
assert.equal(epochFrontierMathLookup.get("gpt-5-6-sol--max")?.canonical_value, 0.561);
assert.equal(epochFrontierMathLookup.get("gpt-5-6-sol-pro")?.canonical_value, 0.52);

const ebrRuns = parseCsvRecords(
  "id_runs,task,Status,stderr,mean_score,Unique display name\n" +
    "first-version,EBR-bench,Success,,0.14,Gemini 3.1 Pro Preview\n" +
    "later-version,EBR-bench,Success,0.02,0.4,Claude Fable 5 (max)\n",
);
const ebrEligibility = { requireStandardError: true } as const;
const ebrRows = epochBenchmarkObservationRows(ebrRuns, "ebr_bench", "EBR-bench", ebrEligibility);
assert.deepEqual(
  ebrRows.map((row) => row.model),
  ["Claude Fable 5 (max)"],
  "Runs without a standard error belong to the incomparable first version",
);
assert.equal(ebrRows[0]?.metadata.score_standard_error, 0.02);
assert.equal(epochBenchmarkCacheMatches(ebrRows, "EBR-bench", ebrEligibility), true);
assert.equal(
  epochBenchmarkCacheMatches(
    epochBenchmarkObservationRows(ebrRuns, "ebr_bench", "EBR-bench"),
    "EBR-bench",
    ebrEligibility,
  ),
  false,
);

const selectedEpochRuns = parseCsvRecords(
  "id_runs,task,started_at,Status,task version,id_model_version,Display name,Unique display name,Organization,mean_score,original_task_name\n" +
    "simple-current,SimpleQA Verified,2026-08-27,Success,1.2.0,gemini-3-1-pro,Gemini 3.1 Pro,Gemini 3.1 Pro,Google,0.71,SimpleQA Verified (anti-abstention)\n" +
    "simple-old,SimpleQA Verified,2026-08-20,Success,1.1.0,gpt-5-6-sol,GPT-5.6 Sol,GPT-5.6 Sol,OpenAI,0.9,SimpleQA Verified\n" +
    "simple-contaminated,SimpleQA Verified,2026-08-27,Success,1.2.0,qwen3-max-2025-09-23,Qwen3 Max,Qwen3 Max,Alibaba,0.99,SimpleQA Verified (anti-abstention)\n" +
    "simple-patch,SimpleQA Verified,2026-08-28,Success,1.2.1,gpt-6-astra,GPT-6 Astra,GPT-6 Astra,OpenAI,0.75,SimpleQA Verified (anti-abstention)\n" +
    "simple-prior,SimpleQA Verified,2026-08-01,Success,1.1.0,claude-opus-5,Claude Opus 5,Claude Opus 5,Anthropic,0.6,SimpleQA Verified (anti-abstention)\n",
);
const simpleQaEligibility = {
  latestTaskVersion: "minor",
  originalTaskName: "SimpleQA Verified (anti-abstention)",
  excludedModelIds: ["qwen3-max-2025-09-23"],
} as const;
assert.deepEqual(
  epochBenchmarkObservationRows(
    selectedEpochRuns,
    "simpleqa_verified",
    "SimpleQA Verified",
    simpleQaEligibility,
  ).map((row) => [row.model_id, row.metadata.benchmark_version]),
  [
    ["gemini-3-1-pro", "1.2"],
    ["gpt-6-astra", "1.2"],
  ],
  "The newest major.minor version pools its patch versions and excludes earlier versions",
);
assert.deepEqual(
  epochBenchmarkObservationRows(
    [
      ...selectedEpochRuns,
      ...parseCsvRecords(
        "id_runs,task,started_at,Status,task version,id_model_version,Display name,Unique display name,Organization,mean_score,original_task_name\n" +
          "simple-next,SimpleQA Verified,2026-09-01,Success,1.3.0,gpt-6-1-sol,GPT-6.1 Sol,GPT-6.1 Sol,OpenAI,0.78,SimpleQA Verified (anti-abstention)\n",
      ),
    ],
    "simpleqa_verified",
    "SimpleQA Verified",
    simpleQaEligibility,
  ).map((row) => row.model_id),
  ["gpt-6-1-sol"],
  "A newer task version replaces the previous one",
);

const automationBenchRows = processAutomationBenchModule(
  "const v=`1.5.3`,W=100,G=5,B=[[1,`Claude Fable 5.1 with Opus 5 fallback`,`70.00%`,`61%`,`80%`,`$0.18*`,`20.00%`,90],[2,`Gemini 3.7 Flash (High)`,`41.20%`,`30%`,`52%`,`$0.07`,`25.10%`,60.5],[3,`GPT-5.6 Sol (Max)`,`39.00%`,`28%`,`50%`,`$0.31†`,`21.00%`,72],[4,`Claude Haiku 5.5 (default fallbacks, Max)§`,`20.40%`,`12%`,`30%`,`$0.10`,``,0],[5,`Claude Fable 5.0 (Max)`,`19.80%`,`11%`,`29%`,`$0.40`,`9.00%`,80.1]],D=[[`Sales`,`Gemini 3.7 Flash (High)`,`40.00%`]],o=`1.4.2`,A=[[1,`Claude Fable 5.0 (Max)`,`50.00%`,`40%`,`60%`,`$0.40`,`30.00%`,70]],g=`1.0.6`,N=657,q=[[1,`Gemini 3.7 Flash (High)`,`30.44%`,`$0.07`]];",
  "https://zapier.com/benchmarks",
);
assert.deepEqual(
  automationBenchRows.map(({ model, canonical_value, cost }) => ({ model, canonical_value, cost })),
  [
    { model: "Gemini 3.7 Flash (High)", canonical_value: 0.3, cost: 0.07 },
    { model: "GPT-5.6 Sol (Max)", canonical_value: 0.28, cost: 0.31 },
    { model: "Claude Haiku 5.5 (default fallbacks, Max)", canonical_value: 0.12, cost: 0.1 },
    { model: "Claude Fable 5.0 (Max)", canonical_value: 0.11, cost: 0.4 },
  ],
  "Only the newest version's pass^5 rows count, without the named-fallback row",
);
const automationBenchLookup = buildBenchmarkObservationLookup(automationBenchRows);
assert.equal(
  findBenchmarkObservation(["Claude Haiku 5.5"], "max", automationBenchLookup)?.canonical_value,
  0.12,
  "A footnote marker leaves the model and effort parseable",
);
assert.equal(
  findBenchmarkObservation(["Claude Fable 5"], "max", automationBenchLookup)?.canonical_value,
  0.11,
  "A zero minor version answers to the bare major release",
);
assert.equal(automationBenchRows[0]?.metadata.benchmark_version, "1.5");
assert.equal(automationBenchRows[1]?.metadata.cost_annotation, "†");

const gdpxResult = (modelId: string, partnerId: string, score: number, tasksScored = 10) => ({
  modelId,
  partnerId,
  tasksScored,
  score,
});
const gdpxModule = {
  models: [
    {
      id: "gpt-6-2-astra",
      name: "GPT 6.2 Astra",
      lab: "OpenAI",
      harness: "Codex",
      reasoning: "Max",
    },
    {
      id: "deepseek-4-1-flash",
      name: "DeepSeek 4.1 Flash 1017",
      lab: "DeepSeek",
      harness: "DeepSeek's Harness",
      reasoning: "Highest",
    },
    {
      id: "ho1",
      name: "HO1",
      lab: "Hinoki",
      harness: "Claude Code",
      reasoning: "Default",
      specialist: "legal",
    },
    { id: "glm-5-3", name: "GLM 5.3", lab: "Z.ai", harness: "ZCode", reasoning: "Max" },
  ],
  overall: {
    "gpt-6-2-astra": { costPerTask: 46.76, tokensPerTask: 315697 },
    "deepseek-4-1-flash": { costPerTask: null, tokensPerTask: 254486 },
  },
  results: [
    gdpxResult("gpt-6-2-astra", "aria", 30),
    gdpxResult("gpt-6-2-astra", "arcverex", 10),
    gdpxResult("gpt-6-2-astra", "chakra", 40),
    gdpxResult("deepseek-4-1-flash", "aria", 10),
    gdpxResult("deepseek-4-1-flash", "arcverex", 99, 0),
    gdpxResult("deepseek-4-1-flash", "chakra", 4),
    gdpxResult("ho1", "chakra", 50),
    gdpxResult("glm-5-3", "chakra", 50),
  ],
};
const gdpxBundle = (module: object) =>
  [
    'let t=[{slug:"chip-design",name:"Chip Design",shortName:"Chip",summary:"RTL"},{slug:"legal",name:"Legal",shortName:"Legal",summary:"Redlines"}];',
    'o=[q("aria","Aria","chip-design","/partners/aria.png"),q("arcverex","Arcverex","chip-design"),q("chakra","Chakra","legal")];',
    `t.exports=JSON.parse('${JSON.stringify(module).replaceAll("'", "\\'")}')`,
  ].join("");
const gdpxRows = processGdpxBundle(gdpxBundle(gdpxModule), "1.0", "https://gdpx.semianalysis.com");
assert.deepEqual(
  gdpxRows.map(({ model, reasoning_effort, rank, canonical_value, cost, metadata }) => ({
    model,
    reasoning_effort,
    rank,
    canonical_value,
    cost,
    metadata,
  })),
  [
    {
      model: "GPT 6.2 Astra (max)",
      reasoning_effort: "max",
      rank: 1,
      canonical_value: 0.3,
      cost: 46.76,
      metadata: { benchmark_version: "1.0", harness: "Codex", output_tokens_per_task: 315697 },
    },
    {
      model: "DeepSeek 4.1 Flash 1017",
      reasoning_effort: null,
      rank: 2,
      canonical_value: 0.07,
      cost: undefined,
      metadata: {
        benchmark_version: "1.0",
        harness: "DeepSeek's Harness",
        output_tokens_per_task: 254486,
      },
    },
  ],
  "Partners average within their domain and domains count equally; unscored results, domain specialists, and models missing a domain are left out",
);
assert.equal(
  findBenchmarkObservation(["GPT-6.2 Astra"], "max", buildBenchmarkObservationLookup(gdpxRows))
    ?.canonical_value,
  0.3,
  "A space where Atlas has a hyphen still names the same model",
);
assert.equal(
  findBenchmarkObservation(
    ["DeepSeek V4.1 Flash", "deepseek/deepseek-v4.1-flash-1017"],
    "max",
    buildBenchmarkObservationLookup(gdpxRows),
  )?.canonical_value,
  0.07,
  "A DeepSeek version without its V names the same release, and a Highest row stands for the model's top effort",
);

const cursorBenchHeader = (cost: string) =>
  `<thead><tr><th aria-label="Rank"></th><th><span>Model</span></th><th><button>Score</button></th><th><button><span class="md:hidden">${cost}</span><span class="hidden md:inline">${cost} / task</span></button></th><th><button><span class="md:hidden">Tokens</span><span class="hidden md:inline">Tokens / task</span></button></th><th><button><span class="md:hidden">Steps</span><span class="hidden md:inline">Steps / task</span></button></th></tr></thead>`;
const cursorBenchRow = (cells: string[]) =>
  `<tr role="button">${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`;
const cursorBenchPage = (cost: string) =>
  [
    "<h1>CursorBench 4.1</h1><table><tbody><tr><td>chart legend</td></tr></tbody></table><table>",
    cursorBenchHeader(cost),
    "<tbody>",
    cursorBenchRow([
      "1",
      '<span class="truncate">Gemini 4 Neon Extra High</span>',
      "65.4<!-- -->%",
      "$<!-- -->10.67",
      "136,273",
      "73",
    ]),
    cursorBenchRow([
      "8",
      '<span class="truncate">Fable 5.2 Max</span>',
      "61.3<!-- -->%",
      "$<!-- -->48.11",
      "541,003",
      "295",
    ]),
    "</tbody></table>",
  ].join("");
const cursorBenchRows = processCursorBenchPage(
  cursorBenchPage("Cost"),
  "https://cursor.com/cursorbench",
);
assert.deepEqual(
  cursorBenchRows.map(
    ({ model, base_model, reasoning_effort, rank, canonical_value, cost, metadata }) => ({
      model,
      base_model,
      reasoning_effort,
      rank,
      canonical_value,
      cost,
      metadata,
    }),
  ),
  [
    {
      model: "Gemini 4 Neon (xhigh)",
      base_model: "Gemini 4 Neon",
      reasoning_effort: "xhigh",
      rank: 1,
      canonical_value: 0.654,
      cost: 10.67,
      metadata: { benchmark_version: "4.1", output_tokens_per_task: 136273 },
    },
    {
      model: "Claude Fable 5.2 (max)",
      base_model: "Claude Fable 5.2",
      reasoning_effort: "max",
      rank: 8,
      canonical_value: 0.613,
      cost: 48.11,
      metadata: { benchmark_version: "4.1", output_tokens_per_task: 541003 },
    },
  ],
  "The effort leaves the model's name, and the table is found by its columns rather than its position",
);
assert.equal(
  findBenchmarkObservation(
    ["Claude Fable 5.2"],
    "max",
    buildBenchmarkObservationLookup(cursorBenchRows),
  )?.canonical_value,
  0.613,
  "A Claude model named by its tier alone gets its family name",
);
assert.deepEqual(
  processCursorBenchPage(cursorBenchPage("Price"), "https://cursor.com/cursorbench"),
  [],
  "A changed column layout yields no rows, so the cached rows stay",
);

const higgsfieldUrl = "https://fnf-api-gw.higgsfield.ai/fnf-arena/leaderboard?category=llm";
const higgsfieldEntry = {
  name: "Opus 5.6",
  provider: "anthropic",
  rank: 2,
  rating: 1179.28,
  ci_low: 1146.56,
  ci_high: 1220.72,
  votes: 1959,
  provisional: false,
  hidden: false,
  on_trial: false,
  is_internal: false,
};
const higgsfieldBoard = {
  comparable: true,
  updated_at: "2026-12-24T18:49:27.236344Z",
  models: [
    higgsfieldEntry,
    { ...higgsfieldEntry, name: "GPT-6.3 Astra", provider: "openai", rank: 3, rating: 1127.87 },
    { ...higgsfieldEntry, name: "New Model", provisional: true },
    { ...higgsfieldEntry, name: "Unrated Model", rating: null },
  ],
};
const higgsfieldRows = processHiggsfieldLeaderboard(higgsfieldBoard, higgsfieldUrl);
assert.deepEqual(
  higgsfieldRows.map(({ base_model, reasoning_effort, canonical_value, observed_at }) => ({
    base_model,
    reasoning_effort,
    canonical_value,
    observed_at,
  })),
  [
    {
      base_model: "Claude Opus 5.6",
      reasoning_effort: null,
      canonical_value: 1179.28,
      observed_at: "2026-12-24",
    },
    {
      base_model: "GPT-6.3 Astra",
      reasoning_effort: null,
      canonical_value: 1127.87,
      observed_at: "2026-12-24",
    },
  ],
  "Only settled ratings are read, and a Claude tier alone gets its family name",
);
assert.equal(
  findBenchmarkObservation(
    ["Claude Opus 5.6"],
    "max",
    buildBenchmarkObservationLookup(higgsfieldRows),
  )?.canonical_value,
  1179.28,
  "A rating without an effort stands for the model at its default effort",
);
assert.deepEqual(
  processHiggsfieldLeaderboard({ ...higgsfieldBoard, comparable: false }, higgsfieldUrl),
  [],
  "Ratings that votes do not connect on one scale are not read",
);
assert.deepEqual(
  processGdpxBundle(
    gdpxBundle({
      ...gdpxModule,
      results: [...gdpxModule.results, gdpxResult("gpt-6-2-astra", "fleet", 80)],
    }),
    "1.0",
    "https://gdpx.semianalysis.com",
  ),
  [],
  "A partner outside the domain list changes the basket, so the bundle yields no rows",
);

const vendingRun = (...dailyValues: number[]) => ({ dailyValues });
const vendingModels = [
  {
    name: "Amazon Ergo",
    lab: "Amazon",
    runs: [vendingRun(5_000, 1_000), vendingRun(5_000, 3_000)],
  },
  { name: "GPT-6.3 Astra", lab: "OpenAI", runs: [vendingRun(5_000, 9_000)] },
  { name: "Unfinished", lab: "OpenAI", runs: [vendingRun()] },
];
assert.deepEqual(
  processVendingBenchModule(
    `var a=JSON.parse(\`${JSON.stringify(vendingModels)}\`),b={"Amazon Ergo":\`default\`,"GPT-6.3 Astra":\`max\`},c={"GPT-6.3 Astra":\`#004334\`};`,
    "<title>Vending-Bench 3 | Andon Labs</title>",
    "https://andonlabs.com/evals/vending-bench-3",
  ).map(({ model, reasoning_effort, rank, canonical_value, metadata }) => ({
    model,
    reasoning_effort,
    rank,
    canonical_value,
    metadata,
  })),
  [
    {
      model: "GPT-6.3 Astra (max)",
      reasoning_effort: "max",
      rank: 1,
      canonical_value: 9_000,
      metadata: { benchmark_version: "3" },
    },
    {
      model: "Amazon Ergo",
      reasoning_effort: null,
      rank: 2,
      canonical_value: 2_000,
      metadata: { benchmark_version: "3", score_standard_error: 1_000 },
    },
  ],
  "A model scores the mean of its runs' final business values, and one with an unfinished run gets no score",
);

const MAZEBENCH_URL = "https://mazebench.com/data/ai-leaderboards.json";
const mazeBenchManifest = {
  axis: { gems_max: 100 },
  leaderboards: [
    { mode: "vision", tools: true },
    { mode: "vision", tools: false },
    { mode: "ascii", tools: true },
    { mode: "ascii", tools: false },
  ],
};
const mazeBenchRun = (board: number, entry: object) => ({
  board,
  entry: { gem_total: 100, benchmark_version: { benchmark_release: "1.1" }, ...entry },
});
const mazeBenchParts = [
  {
    entries: [
      mazeBenchRun(3, {
        model: "gpt-6-astra",
        reasoning: "max",
        gems: 24,
        harness: "Codex",
        cost_usd: 3249.24,
        time_spent_ms: 169_845_400,
        total_tokens: 794_039_268,
        benchmark_version: { label: "v1.1.86", benchmark_release: "1.1" },
        series: {
          performance: [
            { action: 39_010, gems: 18, cost_usd: 1309.4, total_tokens: 370_512_000 },
            { action: 47_655, gems: 19, cost_usd: 1774.1, total_tokens: 465_800_000 },
            { action: 47_690, gems: 19, cost_usd: 1998.6, total_tokens: 476_530_000 },
            { action: 47_702, gems: 20, cost_usd: 2041.3, total_tokens: 485_400_000 },
          ],
          time: [
            { action: 47_655, time_spent_ms: 96_200_000 },
            { action: 47_690, time_spent_ms: 97_300_400 },
            { action: 47_702, time_spent_ms: 99_000_000 },
          ],
        },
      }),
      mazeBenchRun(2, { model: "gpt-6-astra", reasoning: "max", gems: 23, cost_usd: 734.2 }),
    ],
  },
  {
    entries: [
      mazeBenchRun(3, {
        model: "claude-fable-5-2",
        reasoning: "max",
        gems: 22,
        cost_usd: 1790.06,
        time_spent_ms: 344_127_000,
        total_tokens: 192_979_441,
        series: { performance: [{ action: 1, gems: 0, cost_usd: 0.2 }] },
      }),
      mazeBenchRun(3, {
        model: "gemini-4-neon-xhigh",
        reasoning: "xhigh",
        gems: 17,
        cost_usd: 206.04,
      }),
      mazeBenchRun(3, {
        model: "claude-haiku-4-5",
        reasoning: "",
        gems: 1,
        gem_total: 71,
        cost_usd: 38.2,
        benchmark_version: { label: "v1.0.1", benchmark_release: "1.0" },
      }),
      mazeBenchRun(3, { model: "muse-wonder-full-1.0", reasoning: "max", gems: 1, cost_usd: null }),
      mazeBenchRun(3, {
        model: "claude-opus-5-5",
        reasoning: "max",
        gems: 9,
        cost_usd: 2400,
        series: {
          performance_estimated: true,
          performance: [
            { action: 10, gems: 8, cost_usd: 1900 },
            { action: 20, gems: 9, cost_usd: 2100 },
          ],
        },
      }),
    ],
  },
];
const mazeBenchRows = processMazeBenchLeaderboard(mazeBenchManifest, mazeBenchParts, MAZEBENCH_URL);
assert.deepEqual(
  mazeBenchRows.map(({ model, base_model, reasoning_effort, rank, canonical_value, metadata }) => ({
    model,
    base_model,
    reasoning_effort,
    rank,
    canonical_value,
    metadata,
  })),
  [
    {
      model: "claude-fable-5-2 (max)",
      base_model: "claude-fable-5-2",
      reasoning_effort: "max",
      rank: 1,
      canonical_value: 0.22,
      metadata: {
        benchmark_version: "1",
        run_cost_usd: 1790.06,
        run_seconds: 344_127,
        run_tokens: 192_979_441,
      },
    },
    {
      model: "gpt-6-astra (max)",
      base_model: "gpt-6-astra",
      reasoning_effort: "max",
      rank: 2,
      canonical_value: 0.19,
      metadata: {
        benchmark_version: "1",
        run_version: "v1.1.86",
        harness: "Codex",
        run_cost_usd: 1998.6,
        run_seconds: 97_300,
        run_tokens: 476_530_000,
      },
    },
    {
      model: "gemini-4-neon (xhigh)",
      base_model: "gemini-4-neon",
      reasoning_effort: "xhigh",
      rank: 3,
      canonical_value: 0.17,
      metadata: { benchmark_version: "1", run_cost_usd: 206.04 },
    },
    {
      model: "claude-haiku-4-5",
      base_model: "claude-haiku-4-5",
      reasoning_effort: null,
      rank: 4,
      canonical_value: 0.01,
      metadata: { benchmark_version: "1", run_version: "v1.0.1", run_cost_usd: 38.2 },
    },
  ],
  "A run that spent over $2,000 scores its last recorded state within it and a cheaper run its latest; gems count out of the leaderboard's 100 whatever world the run played, and runs with no cost, on another board, or with an unverified estimated series are left out",
);
assert.equal(
  findBenchmarkObservation(["Gemini 4 Neon"], null, buildBenchmarkObservationLookup(mazeBenchRows))
    ?.canonical_value,
  0.17,
  "A slug's repeated effort leaves the model's name, and its only effort stands for the model",
);
assert.equal(
  processMazeBenchLeaderboard(
    mazeBenchManifest,
    [
      ...mazeBenchParts,
      {
        entries: [
          mazeBenchRun(3, {
            model: "gpt-7",
            reasoning: "max",
            gems: 40,
            cost_usd: 900,
            benchmark_version: { label: "v2.0.1", benchmark_release: "2.0" },
          }),
        ],
      },
    ],
    MAZEBENCH_URL,
  )
    .map(({ model, metadata }) => `${model} ${metadata.benchmark_version}`)
    .join(),
  "gpt-7 (max) 2",
  "Releases of one major version share the board; runs of an earlier major version leave it once a newer one has runs",
);
assert.deepEqual(
  processMazeBenchLeaderboard(
    { ...mazeBenchManifest, leaderboards: mazeBenchManifest.leaderboards.slice(0, 3) },
    mazeBenchParts,
    MAZEBENCH_URL,
  ),
  [],
  "A manifest without the ASCII, no-tools board yields no rows",
);

const conflictingModelIdLookup = buildBenchmarkObservationLookup([
  {
    benchmark_key: "weirdml",
    source_url: "https://htihle.github.io/assets/data/weirdml_v3.json",
    model_id: "gpt-5.6-sol",
    model: "GPT-5.6 Sol (max)",
    base_model: "GPT-5.6 Sol",
    reasoning_effort: "max",
    model_creator: "OpenAI",
    rank: 2,
    canonical_value: 0.87,
    observed_at: "2026-07-09",
    metadata: {},
  },
  {
    benchmark_key: "weirdml",
    source_url: "https://htihle.github.io/assets/data/weirdml_v3.json",
    model_id: "gpt-5.6-sol",
    model: "GPT-5.6 Sol Pro (max)",
    base_model: "GPT-5.6 Sol Pro",
    reasoning_effort: "max",
    model_creator: "OpenAI",
    rank: 1,
    canonical_value: 0.89,
    observed_at: "2026-07-09",
    metadata: {},
  },
]);
assert.equal(
  findBenchmarkObservation(["GPT-5.6 Sol"], "max", conflictingModelIdLookup)?.canonical_value,
  0.87,
);
assert.equal(
  findBenchmarkObservation(["GPT-5.6 Sol Pro"], "max", conflictingModelIdLookup)?.canonical_value,
  0.89,
);

const weirdMlUrl = "https://htihle.github.io/assets/data/weirdml_v3.json";
const weirdMlConfigurations = [
  "shapes_generalize",
  "splash_generalize",
  "mystery_box",
  "mystery_box--nohints",
  "ship_detect",
  "ship_tune",
  "reaction_rates",
  "reaction_rates--nohints",
  "scan_stitch",
  "scan_stitch--nohints",
  "shattered_prior",
  "shattered_prior--nohints",
  "night_school",
  "tod_pipeline--nohints",
  "weirdml_bonanza",
];
const weirdMlModel = {
  id: "claude-fable-5-xhigh",
  name: "Claude Fable 5 (xhigh)",
  slug: "anthropic/claude-fable-5",
  reasoning_effort: "xhigh",
  agent: "claude_code",
  harnesses: [{ name: "claude_code", version: "2.1.270" }],
  synthetic: false,
  score: 0.42,
  interval: [0.4, 0.44],
  runs: 75,
  mean_api_cost_usd: 12,
  mean_output_tokens: 1000,
  mean_final_best: 0.6,
  configurations: Object.fromEntries(
    weirdMlConfigurations.map((id) => [
      id,
      {
        score: 0.5,
        n: 5,
        final_best: 0.6,
        mean_api_cost_usd: 12,
        mean_tokens: 2000,
        mean_output_tokens: 1000,
        curve: [
          [0, 0],
          [1, 1],
        ],
      },
    ]),
  ),
};
const weirdMlPayload = {
  schema_version: 1,
  generated: "2026-10-02T10:13:42Z",
  mode: "real",
  source_commit: "fd5d5d5",
  task_count: 11,
  configuration_count: 15,
  configurations: weirdMlConfigurations.map((id) => ({
    id,
    task: id.split("--")[0],
    name: id,
    hint_mode: id.endsWith("--nohints") ? "No hints" : "Hints allowed",
  })),
  models: [weirdMlModel],
  excluded_models: [],
};
const weirdMl = processWeirdMlPayload(weirdMlPayload, weirdMlUrl);
assert.equal(weirdMl.length, 1);
assert.equal(weirdMl[0]?.benchmark_key, "weirdml");
assert.equal(weirdMl[0]?.reasoning_effort, "xhigh");
assert.equal(
  weirdMl[0]?.canonical_value,
  0.42,
  "Use the official aggregate rather than recomputing configuration means",
);
assert.equal(weirdMl[0]?.metadata.configuration_mystery_box_score, 0.5);
assert.equal(weirdMl[0]?.metadata["configuration_mystery_box--nohints_hint_mode"], "No hints");
assert.equal(weirdMl[0]?.metadata.score_ci_low, 0.4);
assert.deepEqual(weirdMl[0]?.metadata.harness_versions, ["2.1.270"]);
assert.equal(weirdMl[0]?.task_run_count, undefined);
assert.equal(weirdMl[0]?.cost, undefined);
assert.ok(!JSON.stringify(weirdMl).includes("curve"));
assert.ok(weirdMlCacheMatches(weirdMl, weirdMlUrl));
const mixedWeirdMlCohorts = [
  weirdMl[0]!,
  {
    ...weirdMl[0]!,
    model_id: "openai/another-model",
    metadata: {
      ...weirdMl[0]!.metadata,
      source_model_id: "another-config",
      model_count: 2,
      generated: "2026-10-03T00:00:00Z",
    },
  },
];
assert.ok(
  weirdMlCacheMatches(mixedWeirdMlCohorts, weirdMlUrl),
  "Retained source rows may come from earlier complete cohorts after leaderboard growth",
);

assert.ok(!weirdMlCacheMatches([], weirdMlUrl));
assert.ok(!weirdMlCacheMatches(weirdMl, "https://htihle.github.io/data/weirdml_data.csv"));
assert.ok(
  !weirdMlCacheMatches(
    weirdMl.map((row) => ({ ...row, benchmark_key: "hle" })),
    weirdMlUrl,
  ),
);
assert.ok(
  !weirdMlCacheMatches(
    weirdMl.map((row) => ({ ...row, metadata: { ...row.metadata, benchmark_version: "2" } })),
    weirdMlUrl,
  ),
);
assert.ok(
  !weirdMlCacheMatches(
    weirdMl.map((row) => ({ ...row, metadata: { ...row.metadata, metric: "avg_acc" } })),
    weirdMlUrl,
  ),
);
for (const invalid of [
  { ...weirdMlPayload, schema_version: 2 },
  { ...weirdMlPayload, mode: "synthetic" },
  { ...weirdMlPayload, configurations: weirdMlPayload.configurations.slice(1) },
  { ...weirdMlPayload, models: [weirdMlModel, weirdMlModel] },
  ...[true, undefined].map((synthetic) => ({
    ...weirdMlPayload,
    models: [{ ...weirdMlModel, synthetic }],
  })),
  ...[NaN, Infinity, -0.1, 1.1, "0.42"].map((score) => ({
    ...weirdMlPayload,
    models: [{ ...weirdMlModel, score }],
  })),
  {
    ...weirdMlPayload,
    models: [
      {
        ...weirdMlModel,
        configurations: { ...weirdMlModel.configurations, mystery_box: { score: 0.5, n: 0 } },
      },
    ],
  },
  { ...weirdMlPayload, models: [{ ...weirdMlModel, runs: 74 }] },
  { ...weirdMlPayload, models: [{ ...weirdMlModel, interval: [0.5, 0.6] }] },
])
  assert.deepEqual(processWeirdMlPayload(invalid, weirdMlUrl), []);
const weirdMlAmbiguous = processWeirdMlPayload(
  {
    ...weirdMlPayload,
    models: [
      weirdMlModel,
      {
        ...weirdMlModel,
        id: "claude-fable-5-opencode",
        agent: "opencode",
        harnesses: [{ name: "opencode", version: "1.18.30" }],
      },
    ],
  },
  weirdMlUrl,
);
assert.equal(weirdMlAmbiguous.length, 2);
assert.ok(weirdMlCacheMatches(weirdMlAmbiguous, weirdMlUrl));
assert.ok(
  !weirdMlCacheMatches(
    weirdMlAmbiguous.map((row) => ({
      ...row,
      metadata: { ...row.metadata, assignment_eligible: true },
    })),
    weirdMlUrl,
  ),
);
assert.ok(weirdMlAmbiguous.every((row) => row.metadata.assignment_eligible === false));
assert.notEqual(
  benchmarkObservationRowKey(weirdMlAmbiguous[0]!),
  benchmarkObservationRowKey(weirdMlAmbiguous[1]!),
);
assert.equal(buildBenchmarkObservationLookup(weirdMlAmbiguous).size, 0);
const weirdMlEpochUrl = "https://epoch.ai/data/external_benchmarks/weirdml_v3.csv";
const weirdMlEpochCsv =
  "Name,Model version,Provider slug,Reasoning effort,Agent,Harness version,Score,Score 95% CI low,Score 95% CI high,Runs,Max performance,Cost per run,Mean output tokens\n" +
  "Claude Fable 5 max display alias,claude-fable-5_xhigh,anthropic/claude-fable-5,xhigh,claude_code,claude_code:2.1.270,0.43,0.4,0.46,75,0.6,12,1000\n";
const weirdMlEpoch = processEpochWeirdMlCsv(weirdMlEpochCsv, weirdMlEpochUrl);
assert.equal(weirdMlEpoch.length, 1);
assert.equal(weirdMlEpoch[0]?.canonical_value, 0.43);
assert.equal(weirdMlEpoch[0]?.cost, undefined, "Mirror resource means remain diagnostics");
assert.deepEqual(
  processEpochWeirdMlCsv("Model version,Accuracy\nmodel,0.8\n", weirdMlEpochUrl),
  [],
);
const weirdMlCombined = mergeWeirdMlRows(weirdMl, weirdMlEpoch);
assert.equal(weirdMlCombined.length, 2);
assert.equal(
  weirdMlCombined[1]?.base_model,
  weirdMl[0]?.base_model,
  "Provider/model, effort and agent reconcile aliases independently of score differences",
);
assert.equal(weirdMlCombined[1]?.canonical_value, 0.43, "Raw scores stay separate");
assert.ok(weirdMlSourceCacheMatches(weirdMlCombined, weirdMlUrl, weirdMlEpochUrl));
assert.ok(
  weirdMlSourceCacheMatches(weirdMl, weirdMlUrl, weirdMlEpochUrl),
  "An unavailable mirror cannot invalidate successfully cached creator evidence",
);
assert.ok(!weirdMlSourceCacheMatches(weirdMlCombined, weirdMlUrl, `${weirdMlEpochUrl}?old`));
assert.ok(
  mergeWeirdMlRows(weirdMlAmbiguous, weirdMlEpoch).every(
    (row) => row.metadata.assignment_eligible === false,
  ),
  "A single mirror row cannot bypass an ambiguous creator configuration",
);
const weirdMlExpandedHarnessCohort = mergeWeirdMlRows(
  weirdMl,
  weirdMlEpoch.map((row) => ({
    ...row,
    metadata: {
      ...row.metadata,
      harness_names: ["claude_code", "claude_code"],
      harness_versions: ["2.1.270", "2.1.280"],
    },
  })),
);
assert.ok(
  weirdMlExpandedHarnessCohort.every((row) => row.metadata.assignment_eligible !== false),
  "A disclosed additional harness version within the same agent is cohort context, not a lost evaluation",
);
assert.notEqual(
  benchmarkObservationRowKey({
    ...weirdMl[0]!,
    model_id: "example/shared-model",
    metadata: { ...weirdMl[0]!.metadata, source_model_id: "example:thinking" },
  }),
  benchmarkObservationRowKey({
    ...weirdMl[0]!,
    model_id: "example/shared-model",
    metadata: { ...weirdMl[0]!.metadata, source_model_id: "example:no-thinking" },
  }),
  "Source configurations sharing one model ID should retain distinct cache identities",
);

function benchmarkObservationBinding(sourceDataKey: string) {
  const binding = BENCHMARK_OBSERVATION_BINDINGS.find(
    (candidate) => candidate.sourceDataKey === sourceDataKey,
  );
  assert.ok(binding);
  return binding;
}

const observationVersions = {
  versionOf: (row: BenchmarkObservationRow) => row.metadata.benchmark_version,
};

function valsView(version: string, tasks: Record<string, unknown>) {
  return { metadata: { updated: "2026-10-07", version }, tasks };
}

function valsDefinition(binding: BenchmarkObservationBinding) {
  const loader: BenchmarkObservationLoader = binding.loader;
  if (loader.kind !== "vals") throw new Error("Expected VALS loader");
  return { ...loader, benchmarkKey: binding.benchmark };
}

const program = processValsBenchmarkView(
  valsView("1", {
    partial: { "openai/gpt-5.6-sol": { accuracy: 82.3 } },
    almost: { "openai/gpt-5.6-sol": { accuracy: 41.5 } },
    strict: { "openai/gpt-5.6-sol": { accuracy: 3 } },
  }),
  valsDefinition(benchmarkObservationBinding("programBench")),
);
assert.deepEqual(
  program.map((row) => row.canonical_value),
  [0.415],
);

const sre = processValsBenchmarkView(
  valsView("1", {
    overall: { "openai/gpt-5.6-sol": { accuracy: 12 } },
    partial: { "openai/gpt-5.6-sol": { accuracy: 59.542 } },
  }),
  valsDefinition(benchmarkObservationBinding("sreBench")),
);
assert.deepEqual(
  sre.map((row) => row.canonical_value),
  [0.59542],
);

const bio = processValsBenchmarkView(
  valsView("1", {
    overall: {
      "openai/gpt-6-astra": {
        accuracy: 79.259,
        reasoning_effort: "max",
        stderr: 0.98,
        cost_per_test: 2.5,
        latency: 510,
        token_tasks_measured: 90,
        token_totals: {
          input_tokens: 9_000_000,
          output_tokens: 450_000,
          reasoning_tokens: 300_000,
        },
      },
      "openai/gpt-6-sol": {
        accuracy: 74.815,
        reasoning_effort: "max",
        avg_input_tokens: 80_000,
        avg_output_tokens: 4_000,
      },
    },
    human_difficult: { "openai/gpt-6-astra": { accuracy: 37.255 } },
  }),
  valsDefinition(benchmarkObservationBinding("bioMysteryBench")),
);
assert.deepEqual(
  bio.map((row) => row.canonical_value),
  [0.79259, 0.74815],
);
assert.equal(bio[0]?.metadata.benchmark_version, "1");
assert.equal(JSON.parse(String(bio[0]?.metadata.source_result_json)).stderr, 0.98);
assert.equal(bio[0]?.metadata.score_standard_error, 0.0098);
// Vals totals tokens over the tasks it measured, output already counting reasoning; older rows give per-task averages.
assert.deepEqual(
  bio.map((row) => [
    row.tokens_per_task,
    row.metadata.input_tokens_per_task,
    row.metadata.output_tokens_per_task,
  ]),
  [
    [105_000, 100_000, 5_000],
    [84_000, 80_000, 4_000],
  ],
);
assert.deepEqual(buildTaskMetrics(null, { biomysterybench: bio[0] })?.biomysterybench, {
  cost: 2.5,
  seconds: 510,
  tokens: 105_000,
  input_tokens: 100_000,
  output_tokens: 5_000,
});

const mystery = processValsBenchmarkView(
  valsView("1", {
    overall: {
      "openai/gpt-6-astra": { accuracy: 53.153, reasoning_effort: "max" },
      "anthropic/claude-opus-5-5": { accuracy: 49.55, compute_effort: "max" },
    },
  }),
  valsDefinition(benchmarkObservationBinding("mysteryMechanism")),
);
assert.deepEqual(
  mystery.map((row) => row.canonical_value),
  [0.53153, 0.4955],
);

// The board's cost covers the whole run, its latency ends at the first motor command, and its stderr is a filler 0.
const robo = processValsBenchmarkView(
  {
    metadata: { updated: "2026-11-18", version: "1", show_stderr: false },
    tasks: {
      overall: {
        "openai/gpt-6.2-astra::max": {
          model_key: "openai/gpt-6.2-astra",
          accuracy: 32.708,
          reasoning_effort: "max",
          stderr: 0,
          cost_per_test: 19.705,
          latency: 58.8,
        },
        "google/cobalt-c-high-1p00::low": {
          model_key: "google/cobalt-c-high-1p00",
          accuracy: 20.417,
          reasoning_effort: "low",
          stderr: 0,
        },
      },
      arm: { "openai/gpt-6.2-astra::max": { accuracy: 59.615 } },
    },
  },
  valsDefinition(benchmarkObservationBinding("roboBench")),
);
assert.deepEqual(
  robo.map((row) => [row.base_model, row.reasoning_effort, row.canonical_value]),
  [
    ["gpt-6.2-astra", "max", 0.32708],
    ["gemini-4-neon", "low", 0.20417],
  ],
);
assert.equal(robo[0]?.metadata.score_standard_error, undefined);
assert.equal(buildTaskMetrics(null, { robo_bench: robo[0] }), null);

for (const binding of BENCHMARK_OBSERVATION_BINDINGS) {
  if (binding.loader.kind !== "vals") continue;
  const definition = valsDefinition(binding);
  const task = definition.canonicalTask;
  const tasks = (accuracy: number) => ({
    [task]: {
      "anthropic/claude-opus-5-5": { accuracy, compute_effort: "max", stderr: 0.7 },
    },
  });
  for (const accuracy of [0, 90]) {
    const current: BenchmarkObservationRow = processValsBenchmarkView(
      valsView("1", tasks(accuracy)),
      definition,
    )[0]!;
    const cached = {
      ...current,
      canonical_value: 0.5,
      cost: 2,
      observed_at: "2026-09-01",
      metadata: { ...current.metadata, source_result_json: '{"accuracy":50,"stderr":1}' },
    };
    assert.deepEqual(
      snapshotRows([cached], [current], 1_793_000_000, {}, benchmarkObservationRowKey),
      [current],
      `${binding.benchmark} must replace a revised observation, including zero scores and missing resources`,
    );
    assert.deepEqual(
      snapshotRows([cached], [], null, {}, benchmarkObservationRowKey),
      [cached],
      `${binding.benchmark} must retain its observation when the source fetch fails`,
    );
  }
  const previous = processValsBenchmarkView(valsView("1", tasks(90)), definition);
  const successor = processValsBenchmarkView(valsView("1.1", tasks(90)), definition);
  assert.equal(successor[0]?.metadata.benchmark_version, "1.1");
  assert.deepEqual(withoutSupersededVersions(previous, previous, observationVersions), previous);
  assert.deepEqual(
    withoutSupersededVersions(previous, successor, observationVersions),
    [],
    `${binding.benchmark} must replace its cached rows when the page publishes another version`,
  );
}

const rsiComponent =
  'const B={"anthropic/claude-fable-5-1":`Claude Code`,"openai/gpt-6-astra":`Codex`};';
const rsiTasks = ["overall", "compression", "lm_training", "harness_engineering", "post_training"];
const rsiResults = Object.fromEntries(
  rsiTasks.map((task) => [
    task,
    {
      "anthropic/claude-fable-5-1": {
        accuracy: 35.03,
        compute_effort: "max",
        provider: "Anthropic",
      },
      "openai/gpt-6-astra": { accuracy: 29.03, reasoning_effort: "max", provider: "OpenAI" },
    },
  ]),
);
const rsiModule = `n={benchmark:\`Vals RSI Index\`,benchmark_id:\`rsi_index\`,version:\`1.1\`,updated:\`2026-10-01\`,tasks:{${rsiTasks.map((task) => `${task}:\`${task}\``).join(",")}},total_models:2},r=JSON.parse(\`${JSON.stringify(rsiResults)}\`);`;
const rsiBinding = benchmarkObservationBinding("rsiBenchmark");
if (rsiBinding.loader.kind !== "vals_rsi") throw new Error("Expected Vals RSI loader");
const rsi = processValsRsiModule(rsiModule, rsiComponent, rsiBinding.loader.sourceUrl);
assert.equal(rsi.length, 10);
assert.deepEqual(
  rsi.filter((row) => row.metadata.task === "overall").map((row) => row.canonical_value),
  [0.3503, 0.2903],
);
assert.equal(rsi.filter((row) => row.metadata.observation_role === "component").length, 8);
assert.equal(rsi[0]?.metadata.harness, "Claude Code");
const rsiUnnamedHarness = processValsRsiModule(
  rsiModule,
  rsiComponent.replace("openai/gpt-6-astra", "openai/gpt-6-sol"),
  rsiBinding.loader.sourceUrl,
);
assert.deepEqual(
  rsiUnnamedHarness.map((row) => row.canonical_value),
  rsi.map((row) => row.canonical_value),
  "A model Vals lists without its agent keeps its score and does not cost the board its refresh",
);
assert.equal(valsRsiCacheMatches(rsiUnnamedHarness), true);
assert.equal(buildBenchmarkObservationLookup(rsi).get("gpt-6-astra--max")?.canonical_value, 0.2903);
assert.equal(valsRsiCacheMatches(rsi), true);
assert.equal(valsRsiCacheMatches(rsi.filter((row) => row.metadata.task !== "compression")), false);
assert.equal(
  valsRsiCacheMatches(
    rsi.map((row) => ({
      ...row,
      metadata: {
        ...row.metadata,
        ...(row.metadata.task === "overall" ? { metric: "five_task_reference_mean" } : {}),
      },
    })),
  ),
  false,
  "The previous five-task aggregate cannot supply the four-task suite under the reused version label",
);
assert.deepEqual(
  processValsRsiModule(
    rsiModule.replace("tasks:{", "tasks:{parameter_golf:`Parameter Golf`,"),
    rsiComponent,
    rsiBinding.loader.sourceUrl,
  ),
  [],
  "A five-task publisher declaration cannot be relabelled as a four-task aggregate",
);
const rsiNextVersion = processValsRsiModule(
  rsiModule.replace("version:`1.1`", "version:`1.2`"),
  rsiComponent,
  rsiBinding.loader.sourceUrl,
);
assert.deepEqual(
  [...new Set(rsiNextVersion.map((row) => row.metadata.benchmark_version))],
  ["1.2"],
  "A new version of the same four-task suite is adopted from the same page",
);
assert.deepEqual(
  withoutSupersededVersions(rsi, rsiNextVersion, observationVersions),
  [],
  "Adopting a new RSI version replaces the cached suite",
);

const surge = processSurgeBenchmarkPageHtml(
  `
	<div>Model Rankings</div>
	<div role="listitem" data-score="45"><div data-leaderboard-rank>1</div><img alt="OpenAI Logo"><div class="head-rank-table-brand">GPT</div><div class="head-rank-table-name">5.6 Sol (Max reasoning)</div></div>
	<div role="listitem" data-score="45"><div data-leaderboard-rank>1</div><img alt="Anthropic Logo"><div class="head-rank-table-brand">Claude</div><div class="head-rank-table-name">Fable 5 (Adaptive Max)</div></div>
	<div role="listitem" data-score="44"><div data-leaderboard-rank>1</div><img alt="Google Logo"><div class="head-rank-table-brand">Gemini</div><div class="head-rank-table-name">3 Pro</div></div>
	<div role="listitem" data-score="43"><div data-leaderboard-rank>1</div><img alt="Kimi Logo"><div class="head-rank-table-brand">Kimi</div><div class="head-rank-table-name">K3 (Max reasoning)</div></div>
	<section></section>
`,
  "chartography",
  "https://surgehq.ai/benchmarks/chartography",
);
const [gptMax, claudeMax, gemini, kimiMax] = surge;
assert.ok(gptMax);
assert.ok(claudeMax);
assert.ok(gemini);
assert.ok(kimiMax);
assert.equal(gptMax.reasoning_effort, "max");
assert.equal(gptMax.canonical_value, 0.45);
assert.equal(gptMax.rank, 1);
assert.equal(claudeMax.base_model, "Claude Fable 5");
assert.equal(claudeMax.reasoning_effort, "max");
assert.equal(claudeMax.canonical_value, 0.45);
assert.equal(claudeMax.rank, 1);
assert.equal(gemini.rank, 3);
assert.equal(kimiMax.model, "Kimi K3 (Max reasoning)");
assert.equal(kimiMax.base_model, "Kimi K3", "A brand that names the model stays in its base model");
assert.equal(kimiMax.reasoning_effort, "max");
assert.equal(kimiMax.model_creator, "Kimi");
const surgeLookup = buildBenchmarkObservationLookup(surge);
assert.equal(findBenchmarkObservation(["Kimi K3"], "max", surgeLookup)?.canonical_value, 0.43);
assert.equal(findBenchmarkObservation(["Kimi K3"], "high", surgeLookup), null);
assert.equal(findBenchmarkObservation(["Kimi K3"], null, surgeLookup)?.canonical_value, 0.43);
assert.equal(
  surgeLookup.has("max--max"),
  false,
  "Effort-label slashes should not create cross-model lookup aliases",
);

const sudoL7 = processSurgeBenchmarkPageHtml(
  `
  <div role="listitem" data-score="41.7"><img alt="Anthropic Logo"><div class="head-rank-table-brand">Claude</div><div class="head-rank-table-name">Opus 5.5 (Adaptive/Max) [Claude Code]</div></div>
  <div role="listitem" data-score="41.7"><img alt="Anthropic Logo"><div class="head-rank-table-brand">Claude</div><div class="head-rank-table-name">Sonnet 5.5 (Adaptive/Max) [Claude Code]</div></div>
  <div role="listitem" data-score="33.9"><img alt="OpenAI Logo"><div class="head-rank-table-brand">GPT</div><div class="head-rank-table-name">6 Astra (Max reasoning) [Codex]</div></div>
  <div role="listitem" data-score="20.6"><img alt="Qwen Logo"><div class="head-rank-table-brand">Qwen</div><div class="head-rank-table-name">3.8 Max (xHigh reasoning) [Qwen Code]</div></div>
  <section><div role="listitem" data-score="99"><div class="lboard-perc-row-title">Unrelated benchmark card</div></div></section>
  `,
  "sudo_l7",
  "https://surgehq.ai/benchmarks/sudo-l7",
);
assert.deepEqual(
  sudoL7.map(({ model, reasoning_effort, rank, canonical_value, metadata }) => ({
    model,
    reasoning_effort,
    rank,
    canonical_value,
    harness: metadata.harness,
  })),
  [
    {
      model: "Claude Opus 5.5 (Adaptive/Max)",
      reasoning_effort: "max",
      rank: 1,
      canonical_value: 0.417,
      harness: "Claude Code",
    },
    {
      model: "Claude Sonnet 5.5 (Adaptive/Max)",
      reasoning_effort: "max",
      rank: 1,
      canonical_value: 0.417,
      harness: "Claude Code",
    },
    {
      model: "GPT 6 Astra (Max reasoning)",
      reasoning_effort: "max",
      rank: 3,
      canonical_value: 0.339,
      harness: "Codex",
    },
    {
      model: "Qwen 3.8 Max (xHigh reasoning)",
      reasoning_effort: "xhigh",
      rank: 4,
      canonical_value: 0.206,
      harness: "Qwen Code",
    },
  ],
);
const sudoL7Lookup = buildBenchmarkObservationLookup(sudoL7);
assert.equal(
  findBenchmarkObservation(["Claude Opus 5.5"], "max", sudoL7Lookup)?.canonical_value,
  0.417,
);
assert.equal(findBenchmarkObservation(["Claude Opus 5.5"], "high", sudoL7Lookup), null);
assert.equal(findBenchmarkObservation(["Qwen3.8 Max"], null, sudoL7Lookup)?.canonical_value, 0.206);
assert.equal(
  findBenchmarkObservation(["Qwen3.8 Max"], "xhigh", sudoL7Lookup)?.canonical_value,
  0.206,
);
assert.equal(findBenchmarkObservation(["Qwen3.8 Max"], "high", sudoL7Lookup), null);

const sudoL7Rerun = sudoL7.map(({ metadata: _harness, ...row }) => ({
  ...row,
  canonical_value: row.canonical_value + 0.05,
  metadata: {},
}));
assert.deepEqual(
  snapshotRows(
    sudoL7,
    sudoL7Rerun,
    1_793_000_000,
    {},
    benchmarkObservationRowKeyFor(sudoL7Rerun),
    (_cached, fetched) => fetched,
  ),
  sudoL7Rerun,
  "A rerun that drops harness labels must replace each model-effort row, not score beside it",
);

const valsScienceRow = {
  ...sudoL7[0]!,
  benchmark_key: "terminal_bench_science",
  source_url: TERMINAL_BENCH_SCIENCE_VALS_URL,
  canonical_value: 0.4857,
  metadata: { task: "overall", harness: "Terminus 2" },
};
const valsScienceRerun = {
  ...valsScienceRow,
  canonical_value: 0.4714,
  metadata: { task: "overall", harness: "Mini-SWE-agent" },
};
assert.deepEqual(
  snapshotRows(
    [valsScienceRow],
    [valsScienceRerun],
    1_793_000_000,
    {},
    benchmarkObservationRowKeyFor([valsScienceRerun]),
  ),
  [valsScienceRerun],
  "A rerun under another harness must replace the earlier run when the source publishes one harness per model and effort",
);
const multiHarnessRows = [
  { ...valsScienceRow, source_url: "https://example.com/multi-harness" },
  { ...valsScienceRerun, source_url: "https://example.com/multi-harness" },
];
const multiHarnessKey = benchmarkObservationRowKeyFor(multiHarnessRows);
assert.notEqual(
  multiHarnessKey(multiHarnessRows[0]!),
  multiHarnessKey(multiHarnessRows[1]!),
  "Harnesses published together for one model and effort remain distinct rows",
);
const unlabelledCombinedRow = {
  ...multiHarnessRows[0]!,
  metadata: { task: "overall" },
};
const combinedKey = benchmarkObservationRowKeyFor([unlabelledCombinedRow, multiHarnessRows[0]!]);
assert.notEqual(
  combinedKey(unlabelledCombinedRow),
  combinedKey(multiHarnessRows[0]!),
  "An unlabelled combined row beside a labelled harness row with the same result remains distinct",
);

const healthcare = processSurgeBenchmarkPageHtml(
  `
  <div role="listitem" data-score="18"><img alt="Meta Logo"><div class="head-rank-table-brand">Muse</div><div class="head-rank-table-name">Wonder 1.0 (Max reasoning)</div></div>
  <div role="listitem" data-score="10.8"><img alt="Google Logo"><div class="head-rank-table-brand">Gemini</div><div class="head-rank-table-name">4 Argon (High reasoning)</div></div>
  `,
  "dayjob_healthcare",
  "https://surgehq.ai/benchmarks/dayjob-healthcare",
);
const healthcareLookup = buildBenchmarkObservationLookup(healthcare);
assert.equal(
  findBenchmarkObservation(["Muse Wonder"], "max", healthcareLookup)?.canonical_value,
  0.18,
);
assert.equal(findBenchmarkObservation(["Muse Wonder Full"], "max", healthcareLookup), null);
assert.equal(findBenchmarkObservation(["Muse Wonder"], "high", healthcareLookup), null);
// Surge labels a board's version beside its title through a page script, and every row on the board carries it.
const versionedSurge = processSurgeBenchmarkPageHtml(
  `
	<script>h1.appendChild(el('<span class="v2-chip">v1.1</span>'));</script>
	<div>Model Rankings</div>
	<div role="listitem" data-score="45"><div data-leaderboard-rank>1</div><img alt="OpenAI Logo"><div class="head-rank-table-brand">GPT</div><div class="head-rank-table-name">5.6 Sol (Max reasoning)</div></div>
	<section></section>
`,
  "handbook_md",
  "https://surgehq.ai/benchmarks/handbook",
);
assert.deepEqual(
  versionedSurge.map((row) => row.metadata.benchmark_version),
  ["1.1"],
);
assert.ok(
  surge.every((row) => !("benchmark_version" in row.metadata)),
  "A board without a version label reports no version",
);

const surgeIndex = processSurgeIntelligenceIndexPageHtml(
  `
  <article id="intelligence-index">
    <div data-ii-item><p data-ii-score-paragraph>72.5</p><img alt="Anthropic Logo"><p data-ii-model-bound>Claude Fable 5</p><p data-ii-reasoning-bound>Adaptive/Max</p></div>
    <div data-ii-item><p data-ii-score-paragraph>71.1</p><img alt="Anthropic Logo"><p data-ii-model-bound>Claude Fable 5</p><p data-ii-reasoning-bound>Default</p></div>
    <div data-ii-item><p data-ii-score-paragraph>68.1</p><img alt="OpenAI Logo"><p data-ii-model-bound>GPT 5.6 Sol</p><p data-ii-reasoning-bound>Max</p></div>
    <div data-ii-status></div>
  </article>
  <article><div data-ii-item><p data-ii-score-paragraph>99.9</p><p data-ii-model-bound>Embedded Model</p></div></article>
  `,
  "surge_intelligence_index",
  "https://surgehq.ai/benchmarks",
);
assert.deepEqual(
  surgeIndex.map(({ model, reasoning_effort, rank, canonical_value }) => ({
    model,
    reasoning_effort,
    rank,
    canonical_value,
  })),
  [
    { model: "Claude Fable 5", reasoning_effort: "max", rank: 1, canonical_value: 0.725 },
    { model: "Claude Fable 5", reasoning_effort: null, rank: 2, canonical_value: 0.711 },
    { model: "GPT 5.6 Sol", reasoning_effort: "max", rank: 3, canonical_value: 0.681 },
  ],
);

const gdpXlsx = processSurgeBenchmarkPageHtml(
  `
	<div>Model Rankings</div>
	<div role="listitem"><div fs-list-field="rank">1</div><img alt="Anthropic Logo"><div class="head-rank-table-brand">Claude</div><div class="head-rank-table-name">Fable 5 (default)</div><div data-score="" fs-list-field="foundational-score">43.1</div></div>
	<div role="listitem"><div fs-list-field="rank">2</div><img alt="OpenAI Logo"><div class="head-rank-table-brand">GPT</div><div class="head-rank-table-name">5.6 Sol (Max reasoning)</div><div data-score="" fs-list-field="foundational-score">40</div></div>
	<div role="listitem"><div fs-list-field="rank">2</div><img alt="Google Logo"><div class="head-rank-table-brand">Gemini</div><div class="head-rank-table-name">3 Pro</div><div data-score="" fs-list-field="foundational-score">40</div></div>
	<div role="listitem"><div class="head-rank-table-name">Unscored placeholder</div></div>
	<section><div role="listitem" data-score="99"><div class="head-rank-table-name">Embedded leaderboard row</div></div></section>
`,
  "gdp_xlsx",
  "https://surgehq.ai/benchmarks/gdp-xlsx",
);
assert.equal(gdpXlsx.length, 3);
assert.deepEqual(
  gdpXlsx.map(({ rank, canonical_value }) => ({ rank, canonical_value })),
  [
    { rank: 1, canonical_value: 0.431 },
    { rank: 2, canonical_value: 0.4 },
    { rank: 2, canonical_value: 0.4 },
  ],
);
assert.equal(gdpXlsx[0]?.base_model, "Claude Fable 5");
assert.equal(gdpXlsx[1]?.reasoning_effort, "max");
const opusConfigurations = processSurgeBenchmarkPageHtml(
  `
  <div role="listitem"><img alt="Anthropic Logo"><div class="head-rank-table-brand">Claude</div><div class="head-rank-table-name">Opus 4.8 (Adaptive/Default/High)</div><div data-score="">34.4</div></div>
  <div role="listitem"><img alt="Anthropic Logo"><div class="head-rank-table-brand">Claude</div><div class="head-rank-table-name">Opus 4.8 (High reasoning)</div><div data-score="">33.8</div></div>
  `,
  "gdp_xlsx",
  "https://surgehq.ai/benchmarks/gdp-xlsx",
);
const excludedOpusConfigurations = excludeAmbiguousConfigurations(
  opusConfigurations,
  benchmarkObservationRowKeyFor(opusConfigurations),
);
assert.deepEqual(
  excludedOpusConfigurations.map((row) => row.metadata.assignment_eligible),
  [false, false],
  "Two source configurations of one model and effort are both kept out of scoring",
);
assert.equal(
  new Set(excludedOpusConfigurations.map(benchmarkObservationRowKeyFor(excludedOpusConfigurations)))
    .size,
  2,
  "Conflicting configurations stay separate stored rows",
);

const legacySurgeMaxRow = {
  ...gptMax,
  model: "GPT 5.6 Sol (Max reasoning)",
};
const currentSurgeMaxRow = {
  ...surge[0]!,
  model: "GPT 5.6 Sol (Adaptive/Max)",
  canonical_value: 0.99,
};
assert.equal(
  benchmarkObservationRowKey(legacySurgeMaxRow),
  benchmarkObservationRowKey(currentSurgeMaxRow),
  "Source display-label changes should preserve the model-effort cache identity",
);
assert.deepEqual(
  snapshotRows([legacySurgeMaxRow, currentSurgeMaxRow], [], null, {}, benchmarkObservationRowKey),
  [currentSurgeMaxRow],
  "Cache hits collapse newly equivalent identities to the later cached row",
);

const legacySurgeDefaultRow = {
  ...surge[0]!,
  model: "GPT 5.6 Sol",
  reasoning_effort: null,
};
const currentSurgeDefaultRow = {
  ...legacySurgeDefaultRow,
  model: "GPT 5.6 Sol (default)",
};
assert.equal(
  benchmarkObservationRowKey(legacySurgeDefaultRow),
  benchmarkObservationRowKey(currentSurgeDefaultRow),
  "Explicit default labels should not manufacture quarantined source rows",
);
assert.notEqual(
  benchmarkObservationRowKey(currentSurgeDefaultRow),
  benchmarkObservationRowKey(currentSurgeMaxRow),
  "Default and explicit max-effort rows should retain distinct source identities",
);

const legacySurgeEffortRow = {
  ...surge[0]!,
  model: "Inkling (Max effort)",
  base_model: "Inkling (Max effort)",
  reasoning_effort: null,
};
const currentSurgeEffortRow = {
  ...legacySurgeEffortRow,
  model: "Inkling (Max reasoning)",
  base_model: "Inkling",
  reasoning_effort: "max",
};
assert.equal(
  benchmarkObservationRowKey(legacySurgeEffortRow),
  benchmarkObservationRowKey(currentSurgeEffortRow),
  "Renamed effort labels should repair historical base-model identities",
);

const frontierMathLookup = buildBenchmarkObservationLookup(frontierMath);
assert.equal(
  findBenchmarkObservation(["GPT-5.6 Sol"], "max", frontierMathLookup)?.canonical_value,
  0.561,
);
assert.equal(findBenchmarkObservation(["GPT-5.6 Sol"], "high", frontierMathLookup), null);

const frontierMathRow = frontierMath[0];
assert.ok(frontierMathRow);

const sharedModelRows = [
  {
    ...frontierMathRow,
    model_id: null,
    model: "Shared Model",
    base_model: "Shared Model",
    model_creator: "provider-a",
  },
  {
    ...frontierMathRow,
    model_id: null,
    model: "Shared Model",
    base_model: "Shared Model",
    model_creator: "provider-b",
  },
];
assert.equal(
  mergeCachedSourceRows([], sharedModelRows, benchmarkObservationRowKey).length,
  2,
  "Benchmark refreshes should preserve same-named models from distinct providers",
);

const collector = new SnapshotRowCollector();
const chess = frontierMath.map((row) => ({
  ...row,
  benchmark_key: "chess_puzzles",
  metadata: {
    ...row.metadata,
    task: "Chess Puzzles",
    task_version: "2.0.0",
    benchmark_version: "2",
  },
}));
const ebr = frontierMath.map((row) => ({
  ...row,
  benchmark_key: "ebr_bench",
  metadata: { ...row.metadata, task: "EBR-bench" },
}));
const handbook = surge.map((row) => ({
  ...row,
  benchmark_key: "handbook_md",
  source_url: "https://surgehq.ai/benchmarks/handbook",
}));
const snapshots = {
  ...Object.fromEntries(
    BENCHMARK_OBSERVATION_BINDINGS.map((binding) => [binding.sourceRowsKey, []]),
  ),
  chartographyRows: surge,
  bioMysteryBenchRows: bio,
  chessPuzzleRows: chess,
  ebrBenchRows: ebr,
  epochCapabilitiesIndexRows: eci,
  frontierMathTier4Rows: frontierMath,
  gdpXlsxRows: gdpXlsx,
  handbookMdRows: handbook,
  mysteryMechanismRows: mystery,
  programBenchRows: program,
  rsiBenchmarkRows: rsi,
  terminalBenchScienceRows: [],
  weirdMlRows: weirdMlCombined,
  fetchedAt: {
    ...Object.fromEntries(
      BENCHMARK_OBSERVATION_BINDINGS.map((binding) => [binding.sourceDataKey, null]),
    ),
    chartography: 1_784_000_004,
    bioMysteryBench: 1_784_000_012,
    chessPuzzles: 1_784_000_002,
    ebrBench: 1_784_000_003,
    epochCapabilitiesIndex: 1_784_000_000,
    frontierMathTier4: 1_784_000_001,
    gdpXlsx: 1_784_000_010,
    handbookMd: 1_784_000_005,
    mysteryMechanism: 1_784_000_013,
    programBench: 1_784_000_011,
    rsiBenchmark: 1_784_000_014,
    weirdMl: 1_784_000_008,
  },
} as unknown as SourceSnapshots;
const expectedBySourceDataKey = {
  chartography: { rows: surge, fetchedAt: 1_784_000_004 },
  bioMysteryBench: { rows: bio, fetchedAt: 1_784_000_012 },
  chessPuzzles: { rows: chess, fetchedAt: 1_784_000_002 },
  ebrBench: { rows: ebr, fetchedAt: 1_784_000_003 },
  epochCapabilitiesIndex: { rows: eci, fetchedAt: 1_784_000_000 },
  frontierMathTier4: { rows: frontierMath, fetchedAt: 1_784_000_001 },
  gdpXlsx: { rows: gdpXlsx, fetchedAt: 1_784_000_010 },
  handbookMd: { rows: handbook, fetchedAt: 1_784_000_005 },
  mysteryMechanism: { rows: mystery, fetchedAt: 1_784_000_013 },
  programBench: { rows: program, fetchedAt: 1_784_000_011 },
  rsiBenchmark: { rows: rsi, fetchedAt: 1_784_000_014 },
  weirdMl: { rows: weirdMlCombined, fetchedAt: 1_784_000_008 },
};
insertBenchmarkObservationRows(collector, snapshots);
for (const [sourceDataKey, expected] of Object.entries(expectedBySourceDataKey)) {
  const binding = benchmarkObservationBinding(sourceDataKey);
  assert.deepEqual(
    readBenchmarkObservationRawCache(collector.records(BENCHMARK_OBSERVATION_RAW_TABLE), binding),
    expected,
  );
  const expectedUrl = "sourceUrl" in binding.loader ? binding.loader.sourceUrl : null;
  if (expectedUrl != null) {
    assert.equal(
      readBenchmarkObservationRawCache(
        collector
          .records(BENCHMARK_OBSERVATION_RAW_TABLE)
          .map((row) =>
            row.source_key === binding.benchmark ? { ...row, url: `${expectedUrl}?stale=1` } : row,
          ),
        binding,
      ),
      null,
      `${binding.benchmark} should invalidate rows from an obsolete source URL`,
    );
  }
}

const persistedProgramRows = collector
  .records(BENCHMARK_OBSERVATION_RAW_TABLE)
  .map((row) =>
    row.source_key === "programbench"
      ? { ...row, metadata_json: JSON.stringify({ task: "partial" }) }
      : row,
  );
assert.equal(
  readBenchmarkObservationRawCache(
    persistedProgramRows,
    benchmarkObservationBinding("programBench"),
  ),
  null,
  "ProgramBench cache rows from the previous metric must refetch",
);

const persistedFrontierMathRows = collector
  .records(BENCHMARK_OBSERVATION_RAW_TABLE)
  .map((row) =>
    row.source_key === "frontiermath_tier_4" && row.model === "GPT-5.6 Sol (pro, max)"
      ? { ...row, base_model: "GPT-5.6 Sol" }
      : row,
  );
const migratedFrontierMath = readBenchmarkObservationRawCache(
  persistedFrontierMathRows,
  benchmarkObservationBinding("frontierMathTier4"),
);
assert.equal(
  migratedFrontierMath?.rows.find((row) => row.model === "GPT-5.6 Sol (pro, max)")?.base_model,
  "GPT-5.6 Sol pro",
  "Cache reads should apply the current GPT configuration-and-effort identity",
);
assert.equal(
  buildBenchmarkObservationLookup(migratedFrontierMath?.rows ?? []).get("gpt-5-6-sol--max")
    ?.canonical_value,
  0.561,
  "A cached Pro Max row should not replace the plain model's Max observation",
);

// ARC-AGI-3 scores only Standard runs and spreads each run's total cost over the 55 semi-private environments; Provider Adapter runs stay as unranked provenance.
const ARC_V3_URL = "https://arcprize.org/media/data/leaderboard/v3.json";
const arcV3 = (modelId: string, modelDisplayName: string, modelGroup: string, score: number) => ({
  datasetId: "v3_Semi_Private",
  modelId,
  modelDisplayName,
  modelGroup,
  providerDisplayName: "OpenAI",
  modelType: "CoT",
  score,
  cost: 27_500,
  display: true,
});
const standardMax = arcV3("openai-gpt-6-astra-max", "GPT-6 Astra (Max)", "openai-gpt-6-astra", 0.6);
const arcV3Rows = processArcPrizeLeaderboardJson(
  {
    generatedAt: "2026-12-04T23:23:47.832Z",
    evaluations: [
      standardMax,
      standardMax,
      arcV3("openai-gpt-6-astra-high", "GPT-6 Astra (High)", "openai-gpt-6-astra", 0.6),
      arcV3("openai-gpt-5-2-high", "GPT-5.2 (High)²", "openai-gpt-5-2", 0.3),
      arcV3(
        "openai-gpt-6-astra-max-provider-adapter",
        "GPT-6 Astra - Provider Adapter (Max)",
        "openai-gpt-6-astra-provider-adapter",
        0.98,
      ),
      // Adapter evidence in the ID alone is ambiguous, so the run is neither scored nor kept.
      arcV3("openai-gpt-6-luna-max-provider-adapter", "GPT-6 Luna (Max)", "openai-gpt-6-luna", 0.5),
      { ...arcV3("tufa-labs-2026", "Tufa Labs", "Kaggle", 0.72), modelType: "Custom" },
      {
        ...arcV3("inception-mercury-3", "Mercury 3 (High)", "inception-mercury-3", 0.1),
        modelType: "Diffusion",
      },
      arcV3("human-panel", "Human Panel", "Human", 1),
      {
        ...arcV3("openai-gpt-6-sol-max", "GPT-6 Sol (Max)", "openai-gpt-6-sol", 0.4),
        display: false,
      },
      {
        ...arcV3("openai-gpt-6-terra-max", "GPT-6 Terra (Max)", "openai-gpt-6-terra", 0.4),
        datasetId: "v3_Public",
      },
    ],
  },
  { benchmarkKey: "arc_agi_3", datasetId: "v3_Semi_Private", sourceUrl: ARC_V3_URL },
);
assert.deepEqual(
  arcV3Rows.map((row) => [row.model, row.base_model, row.reasoning_effort, row.rank, row.metadata]),
  [
    ["GPT-6 Astra (Max)", "GPT-6 Astra", "max", 1, { harness: "standard" }],
    ["GPT-6 Astra (High)", "GPT-6 Astra", "high", 1, { harness: "standard" }],
    ["GPT-5.2 (High)", "GPT-5.2", "high", 3, { harness: "standard" }],
    [
      "GPT-6 Astra - Provider Adapter (Max)",
      "GPT-6 Astra",
      "max",
      null,
      { observation_role: "component", harness: "provider_adapter" },
    ],
  ],
);
assert.deepEqual(
  [arcV3Rows[0]!.cost, arcV3Rows[0]!.total_cost_usd, arcV3Rows[0]!.task_run_count],
  [500, 27_500, 55],
);
assert.equal(arcV3Rows[0]!.observed_at, "2026-12-04T23:23:47.832Z");
assert.equal(arcPrizeCacheMatches(arcV3Rows, "arc_agi_3"), true);
assert.equal(
  arcPrizeCacheMatches([{ ...arcV3Rows[0]!, cost: 400 }], "arc_agi_3"),
  false,
  "A cached cost that disagrees with the 55-environment total is rejected",
);
assert.equal(
  arcPrizeCacheMatches([{ ...arcV3Rows[0]!, metadata: {} }], "arc_agi_3"),
  false,
  "Cached ARC-AGI-3 rows without a harness predate the Standard-only contract",
);
const [arcV2Row] = processArcPrizeLeaderboardJson(
  {
    evaluations: [
      {
        ...arcV3("openai-gpt-6-astra-max", "GPT-6 Astra (Max)", "openai-gpt-6-astra", 0.45),
        datasetId: "v2_Semi_Private",
        cost: undefined,
        costPerTask: 1.5,
      },
    ],
  },
  {
    benchmarkKey: "arc_agi_2",
    datasetId: "v2_Semi_Private",
    sourceUrl: "https://arcprize.org/media/data/leaderboard/v2.json",
  },
);
assert.deepEqual(
  [arcV2Row?.cost, arcV2Row?.task_run_count, arcV2Row?.metadata, arcV2Row?.rank],
  [1.5, undefined, {}, 1],
  "ARC-AGI-2 reports its own per-task cost and has no harness split",
);
