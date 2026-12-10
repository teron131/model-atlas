/** Verifies AA benchmark-page resource parsing for benchmark telemetry. */

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import {
  ARTIFICIAL_ANALYSIS_BENCHMARK_RESOURCE_PAGES,
  artificialAnalysisEvaluationVersion,
  buildArtificialAnalysisResourceLookup,
  buildArtificialAnalysisSourceDefaultResourceLookup,
  findArtificialAnalysisBenchmarkResourceRow,
  getArtificialAnalysisBenchmarkResourceStats,
  processArtificialAnalysisBenchmarkResourceRows,
  processArtificialAnalysisRunCounts,
} from "../src/model-atlas/sources/artificial-analysis/benchmark-resources";

function assertDeepEqual(actual: unknown, expected: unknown): void {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  if (actualJson !== expectedJson) {
    throw new Error(`Expected ${expectedJson}, got ${actualJson}`);
  }
}

function assertApprox(actual: number | null | undefined, expected: number): void {
  if (actual == null || !Number.isFinite(actual) || Math.abs(actual - expected) > 1e-12) {
    throw new Error(`Expected ${expected}, got ${String(actual)}`);
  }
}

function resourceTelemetry({
  input,
  answer,
  reasoning,
  totalCost,
  secondsPerTask,
}: {
  input: number;
  answer: number;
  reasoning: number;
  totalCost: number;
  secondsPerTask: number;
}) {
  return {
    tokenCounts: {
      inputTokens: input,
      answerTokens: answer,
      reasoningTokens: reasoning,
      outputTokens: answer + reasoning,
    },
    evalCost: { total: totalCost },
    evalTimePerTask: secondsPerTask,
  };
}

const hlePage = {
  benchmark_key: "hle",
  url: "https://artificialanalysis.ai/evaluations/humanitys-last-exam",
  evaluation_slug: "hle-diamond",
  task_run_count: 2,
};
assertDeepEqual(
  [
    "GDPval-AA v2.1 Benchmark | Artificial Analysis",
    "AA-Briefcase v1.1: Agentic Knowledge Work Benchmark | Artificial Analysis",
    "Terminal-Bench 4.0 Benchmark | Artificial Analysis",
    "GDP.pdf Benchmark | Artificial Analysis",
  ].map(artificialAnalysisEvaluationVersion),
  ["2.1", "1.1", "4.0", null],
);
const sciencePage = {
  ...ARTIFICIAL_ANALYSIS_BENCHMARK_RESOURCE_PAGES.find(
    (page) => page.benchmark_key === "terminal_bench_science",
  )!,
  task_run_count: 210,
};
const scienceRows = [
  {
    slug: "example-model",
    name: "Example Model",
    creator: { name: "OpenAI", slug: "openai" },
    score: 0.5,
  },
];
assertDeepEqual(
  processArtificialAnalysisBenchmarkResourceRows(scienceRows, sciencePage, "0.1").map(
    (row) => row.benchmark_version,
  ),
  ["0.1"],
);
// The combined series stays on the official suite's version, so a page that moved to another one supplies nothing.
assertDeepEqual(
  processArtificialAnalysisBenchmarkResourceRows(scienceRows, sciencePage, "0.2"),
  [],
);
const omnisciencePage = {
  ...ARTIFICIAL_ANALYSIS_BENCHMARK_RESOURCE_PAGES.find(
    (page) => page.benchmark_key === "omniscience_accuracy",
  )!,
  task_run_count: 3000,
};
assertDeepEqual(
  processArtificialAnalysisBenchmarkResourceRows(
    [
      {
        slug: "example-model",
        name: "Example Model",
        creator: { name: "OpenAI", slug: "openai" },
        accuracy: 0.61,
        score: 12,
      },
    ],
    omnisciencePage,
    "1.1",
  ).map((row) => row.score),
  [0.61],
);
const configuredBriefcasePage = ARTIFICIAL_ANALYSIS_BENCHMARK_RESOURCE_PAGES.find(
  (page) => page.benchmark_key === "briefcase",
);
if (configuredBriefcasePage == null) {
  throw new Error("Briefcase AA benchmark resource page is missing");
}
const briefcasePage = {
  ...configuredBriefcasePage,
  task_run_count: 2,
};
const hleRows = processArtificialAnalysisBenchmarkResourceRows(
  [
    {
      name: "Claude Fable 5 (Adaptive Reasoning, Max Effort, Opus 4.8 Fallback)",
      shortName: "Claude Fable 5 (with fallback)",
      slug: "claude-fable-5",
      creator: {
        name: "Anthropic",
        slug: "anthropic",
      },
      score: 0.42,
      ...resourceTelemetry({
        input: 20,
        answer: 30,
        reasoning: 50,
        totalCost: 4,
        secondsPerTask: 12,
      }),
    },
    {
      name: "Missing Score",
      slug: "missing-score",
      creator: {
        name: "Test",
        slug: "test",
      },
      ...resourceTelemetry({
        input: 20,
        answer: 80,
        reasoning: 0,
        totalCost: 4,
        secondsPerTask: 12,
      }),
    },
  ],
  hlePage,
  null,
);

assertDeepEqual(hleRows, [
  {
    benchmark_key: "hle",
    source_url: "https://artificialanalysis.ai/evaluations/humanitys-last-exam",
    benchmark_version: null,
    model_id: "anthropic/claude-fable-5",
    model: "Claude Fable 5",
    provider: "Anthropic",
    provider_id: "anthropic",
    reasoning_effort: "max",
    score: 0.42,
    task_run_count: 2,
    cost_per_task_usd: 2,
    seconds_per_task: 12,
    tokens_per_task: 50,
    input_tokens_per_task: 10,
    output_tokens_per_task: 40,
    answer_tokens_per_task: 15,
    reasoning_tokens_per_task: 25,
  },
]);

const hleLookup = buildArtificialAnalysisSourceDefaultResourceLookup(hleRows);
assertDeepEqual(
  findArtificialAnalysisBenchmarkResourceRow("hle", ["Claude Fable 5"], hleLookup)
    ?.cost_per_task_usd,
  2,
);
assertDeepEqual(
  findArtificialAnalysisBenchmarkResourceRow("critpt", ["Claude Fable 5 max"], hleLookup),
  null,
);

const partialResources = processArtificialAnalysisBenchmarkResourceRows(
  [
    {
      name: "Missing Time",
      slug: "missing-time",
      creator: { name: "Test", slug: "test" },
      score: 0.5,
      tokenCounts: { inputTokens: 100, answerTokens: 20, reasoningTokens: 30 },
      evalCost: { total: 5 },
    },
    {
      name: "Missing Cost",
      slug: "missing-cost",
      creator: { name: "Test", slug: "test" },
      score: 0.4,
      tokenCounts: { inputTokens: 100, answerTokens: 20, reasoningTokens: 30 },
      evalTimePerTask: 7,
    },
  ],
  hlePage,
  null,
);
const withoutTime = partialResources.find((row) => row.model === "Missing Time")!;
assertDeepEqual(withoutTime.cost_per_task_usd, 2.5);
assertDeepEqual(withoutTime.seconds_per_task, null);
assertDeepEqual(withoutTime.output_tokens_per_task, 25);
const withoutCost = partialResources.find((row) => row.model === "Missing Cost")!;
assertDeepEqual(withoutCost.cost_per_task_usd, null);
assertDeepEqual(withoutCost.seconds_per_task, 7);
assertDeepEqual(withoutCost.output_tokens_per_task, 25);
const [withoutOutput] = processArtificialAnalysisBenchmarkResourceRows(
  [
    {
      name: "Unknown Output",
      slug: "unknown-output",
      creator: { name: "Test", slug: "test" },
      score: 0.5,
      tokenCounts: { inputTokens: 100 },
      evalCost: { total: 5 },
    },
  ],
  hlePage,
  null,
);
assertDeepEqual(withoutOutput?.cost_per_task_usd, 2.5);
assertDeepEqual(withoutOutput?.output_tokens_per_task, null);
assertDeepEqual(withoutOutput?.tokens_per_task, null);
assertDeepEqual(withoutOutput?.input_tokens_per_task, 50);

assertDeepEqual(
  processArtificialAnalysisBenchmarkResourceRows(
    [
      {
        shortName: "Claude Fable 5 (max)",
        slug: "claude-fable-5",
        creator: {
          name: "Anthropic",
          slug: "anthropic",
        },
        score: 1500,
        ...resourceTelemetry({
          input: 20,
          answer: 30,
          reasoning: 50,
          totalCost: 6,
          secondsPerTask: 6,
        }),
      },
    ],
    briefcasePage,
    null,
  )[0]?.seconds_per_task,
  6,
);

const effortRows = processArtificialAnalysisBenchmarkResourceRows(
  [
    {
      shortName: "GPT-5.2",
      slug: "gpt-5-2-non-reasoning",
      creator: {
        name: "OpenAI",
        slug: "openai",
      },
      score: 0.1,
      ...resourceTelemetry({
        input: 8,
        answer: 12,
        reasoning: 0,
        totalCost: 0.2,
        secondsPerTask: 2,
      }),
    },
    {
      shortName: "GPT-5.2 (low)",
      slug: "gpt-5-2-low",
      creator: {
        name: "OpenAI",
        slug: "openai",
      },
      score: 0.4,
      ...resourceTelemetry({
        input: 20,
        answer: 30,
        reasoning: 0,
        totalCost: 1,
        secondsPerTask: 10,
      }),
    },
    {
      shortName: "GPT-5.2 (xhigh)",
      slug: "gpt-5-2",
      creator: {
        name: "OpenAI",
        slug: "openai",
      },
      score: 0.3,
      ...resourceTelemetry({
        input: 80,
        answer: 120,
        reasoning: 0,
        totalCost: 4,
        secondsPerTask: 40,
      }),
    },
    {
      shortName: "GPT-5.2 (max)",
      slug: "gpt-5-2-max",
      creator: {
        name: "OpenAI",
        slug: "openai",
      },
      score: 0.35,
      ...resourceTelemetry({
        input: 100,
        answer: 140,
        reasoning: 0,
        totalCost: 6,
        secondsPerTask: 60,
      }),
    },
    {
      shortName: "Qwen3.7 Max",
      slug: "qwen3-7-max",
      creator: {
        name: "Alibaba",
        slug: "alibaba",
      },
      score: 0.25,
      ...resourceTelemetry({
        input: 100,
        answer: 140,
        reasoning: 0,
        totalCost: 6,
        secondsPerTask: 60,
      }),
    },
  ],
  hlePage,
  null,
);
const effortLookup = buildArtificialAnalysisSourceDefaultResourceLookup(effortRows);
const effortObservationLookup = buildArtificialAnalysisResourceLookup(effortRows);
assertDeepEqual(
  findArtificialAnalysisBenchmarkResourceRow(
    "hle",
    ["openai/gpt-5-2-non-reasoning"],
    effortObservationLookup,
  )?.reasoning_effort,
  "none",
);
assertDeepEqual(
  findArtificialAnalysisBenchmarkResourceRow("hle", ["openai/gpt-5-2-low"], effortObservationLookup)
    ?.reasoning_effort,
  "low",
);
assertDeepEqual(
  findArtificialAnalysisBenchmarkResourceRow("hle", ["openai/gpt-5-2-max"], effortObservationLookup)
    ?.reasoning_effort,
  "max",
);
assertDeepEqual(
  findArtificialAnalysisBenchmarkResourceRow(
    "hle",
    ["alibaba/qwen3-7-max"],
    effortObservationLookup,
  )?.reasoning_effort,
  null,
);
for (const candidateName of [
  "GPT-5.2",
  "GPT-5.2 low",
  "GPT-5.2 xhigh",
  "openai/gpt-5-2-non-reasoning",
  "openai/gpt-5-2-low",
  "openai/gpt-5-2",
  "openai/gpt-5-2-max",
]) {
  const defaultRow = findArtificialAnalysisBenchmarkResourceRow(
    "hle",
    [candidateName],
    effortLookup,
  );
  assertDeepEqual(defaultRow?.reasoning_effort, "max");
  assertDeepEqual(defaultRow?.score, 0.35);
  assertApprox(defaultRow?.cost_per_task_usd, 3);
}

// Runs are questions times repeats; category cells span rows, versions are ignored, and approximate or repeated names resolve to nothing.
const methodologyHtml = `
<table><thead><tr><th>Category</th><th>Evaluation</th><th>Questions</th><th>Repeats</th></tr></thead><tbody>
<tr><td rowspan="2">Science (25%)</td><td>Terminal-Bench-Science 0.1</td><td>70 (5 domains)</td><td>3</td></tr>
<tr><td>CritPt v2 (Hard Subset)</td><td>40 (hard subset of 70)</td><td>5</td></tr>
<tr><td>General</td><td>HLE-Diamond</td><td>1,000 (500 reasoning, 500 knowledge)</td><td>1</td></tr>
</tbody></table>
<table><tr><th>Category</th><th>Evaluation</th><th>Questions</th><th>Repeats</th></tr>
<tr><td rowspan="3">Other</td><td>CritPt v2</td><td>70</td><td>5</td></tr>
<tr><td>Global-MMLU-Lite</td><td>~6,000 (~400 per language)</td><td>1</td></tr>
<tr><td>HLE-Diamond</td><td>1,000</td><td>1</td></tr>
</table>
<table><tr><th></th><th>Artificial Analysis</th></tr><tr><td>Judge</td><td>GPT-5.6 Luna</td></tr></table>`;
assertDeepEqual(Object.fromEntries(processArtificialAnalysisRunCounts(methodologyHtml)), {
  "Terminal-Bench-Science": 210,
  "CritPt (Hard Subset)": 200,
  CritPt: 350,
});

let activeRequests = 0;
let maxActiveRequests = 0;
let completedRequests = 0;
const server = createServer((request, response) => {
  if (request.url === "/methodology") {
    response.end(methodologyHtml);
    return;
  }
  activeRequests += 1;
  maxActiveRequests = Math.max(maxActiveRequests, activeRequests);
  setTimeout(() => {
    activeRequests -= 1;
    completedRequests += 1;
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("not found");
  }, 350);
});

assertDeepEqual(await getArtificialAnalysisBenchmarkResourceStats({ pages: [] }), {
  fetched_at_epoch_seconds: null,
  data: [],
});

await new Promise<void>((resolve) => {
  server.listen(0, "127.0.0.1", resolve);
});
try {
  const address = server.address() as AddressInfo;
  const failedPayload = await getArtificialAnalysisBenchmarkResourceStats({
    concurrency: 2,
    methodologyUrl: `http://127.0.0.1:${address.port}/methodology`,
    pages: Array.from({ length: 6 }, (_, index) => ({
      benchmark_key: `test_${index}`,
      url: `http://127.0.0.1:${address.port}/${index}`,
      evaluation_slug: `test-${index}`,
      methodology_name: "CritPt (Hard Subset)",
    })),
  });
  assertDeepEqual(failedPayload.fetched_at_epoch_seconds, null);
  assertDeepEqual(completedRequests, 12);
  assertDeepEqual(maxActiveRequests, 2);
} finally {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

// A complete page still publishing another version than its pinned one supplies no rows yet leaves the source fresh.
const pinnedServer = createServer((request, response) => {
  if (request.url === "/methodology") {
    response.end(methodologyHtml);
  } else if (request.url === "/page") {
    response.end("<title>CritPt v1.0 Benchmark | Artificial Analysis</title>");
  } else if (request.url === "/api/evaluations/full/models") {
    response.end(
      JSON.stringify([
        { slug: "example-model", name: "Example Model", creator: { name: "OpenAI" }, score: 0.9 },
      ]),
    );
  } else if (request.url === "/api/evaluations/hard/models") {
    response.end(
      JSON.stringify([
        {
          slug: "example-model",
          name: "Example Model",
          creator: { name: "OpenAI" },
          score: 0.4,
          tokenCounts: { inputTokens: 400, answerTokens: 200, reasoningTokens: 400 },
          evalCost: { total: 200 },
          evalTimePerTask: 30,
        },
      ]),
    );
  } else {
    response.writeHead(404);
    response.end();
  }
});
await new Promise<void>((resolve) => {
  pinnedServer.listen(0, "127.0.0.1", resolve);
});
try {
  const origin = `http://127.0.0.1:${(pinnedServer.address() as AddressInfo).port}`;
  const pinnedPayload = await getArtificialAnalysisBenchmarkResourceStats({
    methodologyUrl: `${origin}/methodology`,
    pages: [
      {
        benchmark_key: "critpt",
        url: `${origin}/page`,
        evaluation_slug: "full",
        methodology_name: "CritPt (Hard Subset)",
        version: "2.0",
      },
    ],
  });
  if (pinnedPayload.fetched_at_epoch_seconds == null) throw new Error("Expected a fresh source");
  assertDeepEqual(pinnedPayload.data, []);

  // Rows come from the page's own evaluation slug, never the page URL's.
  const slugPayload = await getArtificialAnalysisBenchmarkResourceStats({
    methodologyUrl: `${origin}/methodology`,
    pages: [
      {
        benchmark_key: "critpt",
        url: `${origin}/page`,
        evaluation_slug: "hard",
        methodology_name: "CritPt (Hard Subset)",
      },
    ],
  });
  assertDeepEqual(
    slugPayload.data.map((row) => [
      row.score,
      row.cost_per_task_usd,
      row.seconds_per_task,
      row.tokens_per_task,
      row.benchmark_version,
    ]),
    [[0.4, 1, 30, 5, "1.0"]],
  );
} finally {
  await new Promise<void>((resolve) => {
    pinnedServer.close(() => resolve());
  });
}
