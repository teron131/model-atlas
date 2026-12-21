/**
 * Artificial Analysis benchmark scores and per-task resource measurements from each evaluation's per-model JSON, versioned by the evaluation page's title.
 *
 * Page source: https://artificialanalysis.ai/evaluations
 * Page source: https://artificialanalysis.ai/methodology/intelligence-benchmarking
 */

import { ARTIFICIAL_ANALYSIS_RESOURCE_PAGE_ADAPTERS } from "../../benchmarks/registry";
import {
  canonicalReasoningEffort,
  normalizeModelToken,
  parseSlugEffort,
  reasoningEffortRank,
} from "../../identity/normalization";
import {
  asFiniteNumber,
  asNonEmptyString,
  asRecord,
  type JsonObject,
  mapWithConcurrency,
  nowEpochSeconds,
} from "../../runtime";
import { stripHtmlTags } from "../parsing";
import { fetchSourceText, SourceQueueTimeoutError } from "../request-scheduler";
import {
  cleanArtificialAnalysisModelName,
  parseArtificialAnalysisReasoningEffort,
} from "./model-labels";
import { artificialAnalysisPageTitle, getArtificialAnalysisEvaluationModels } from "./page-data";

const METHODOLOGY_URL = "https://artificialanalysis.ai/methodology/intelligence-benchmarking";

const DEFAULT_CONCURRENCY = 3;

const PAGE_FETCH_ATTEMPTS = 2;

type ArtificialAnalysisBenchmarkResourcePage = {
  benchmark_key: string;
  url: string;
  evaluation_slug: string;
  score_field?: string;
  methodology_name: string;
  version?: string;
};

type RunCountedPage = Omit<ArtificialAnalysisBenchmarkResourcePage, "methodology_name"> & {
  task_run_count: number;
};

type ArtificialAnalysisBenchmarkResourceOptions = {
  pages?: readonly ArtificialAnalysisBenchmarkResourcePage[];
  methodologyUrl?: string;
  concurrency?: number;
};

export type ArtificialAnalysisBenchmarkResourceRow = {
  benchmark_key: string;
  source_url: string;
  /** The version in the evaluation page's title; null where the title carries none. */
  benchmark_version: string | null;
  model_id: string;
  model: string;
  provider: string;
  provider_id: string | null;
  reasoning_effort: string | null;
  score: number;
  task_run_count: number;
  cost_per_task_usd: number | null;
  seconds_per_task: number | null;
  tokens_per_task: number | null;
  input_tokens_per_task: number | null;
  output_tokens_per_task: number | null;
  answer_tokens_per_task: number | null;
  reasoning_tokens_per_task: number | null;
};

type ArtificialAnalysisBenchmarkResourcePayload = {
  fetched_at_epoch_seconds: number | null;
  data: ArtificialAnalysisBenchmarkResourceRow[];
};

export type ArtificialAnalysisBenchmarkResourceLookup = ReadonlyMap<
  string,
  ReadonlyMap<string, ArtificialAnalysisBenchmarkResourceRow>
>;

export const ARTIFICIAL_ANALYSIS_BENCHMARK_RESOURCE_PAGES =
  ARTIFICIAL_ANALYSIS_RESOURCE_PAGE_ADAPTERS.map(
    (page): ArtificialAnalysisBenchmarkResourcePage => ({
      benchmark_key: page.benchmarkKey,
      url: page.url,
      evaluation_slug: page.evaluationSlug,
      ...(page.scoreField == null ? {} : { score_field: page.scoreField }),
      methodology_name: page.methodologyName,
      ...(page.version == null ? {} : { version: page.version }),
    }),
  );

export async function getArtificialAnalysisBenchmarkResourceStats(
  options: ArtificialAnalysisBenchmarkResourceOptions = {},
): Promise<ArtificialAnalysisBenchmarkResourcePayload> {
  const pages = options.pages ?? ARTIFICIAL_ANALYSIS_BENCHMARK_RESOURCE_PAGES;
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  if (pages.length === 0) return { fetched_at_epoch_seconds: null, data: [] };
  let runCounts: ReadonlyMap<string, number>;
  try {
    runCounts = processArtificialAnalysisRunCounts(
      await fetchSourceText(options.methodologyUrl ?? METHODOLOGY_URL),
    );
  } catch {
    return { fetched_at_epoch_seconds: null, data: [] };
  }
  // A page the methodology table no longer lists cannot be divided into runs, so it completes nothing and its cached rows stay in place.
  const pageResults = await mapWithConcurrency(pages, concurrency, async (page) => {
    const taskRunCount = runCounts.get(evaluationName(page.methodology_name));
    return taskRunCount == null
      ? null
      : getCompleteBenchmarkResourceRows({ ...page, task_run_count: taskRunCount });
  });
  const allPagesComplete =
    pageResults.length === pages.length && pageResults.every((rows) => rows != null);
  const resourceRows = pageResults
    .flatMap((rows) => rows ?? [])
    .sort((left, right) =>
      `${left.benchmark_key}/${left.model_id}`.localeCompare(
        `${right.benchmark_key}/${right.model_id}`,
      ),
    );
  return {
    fetched_at_epoch_seconds: allPagesComplete ? nowEpochSeconds() : null,
    data: resourceRows,
  };
}

/** Each methodology table row gives an evaluation's questions and repeats, whose product is its runs; a name listed twice, or a count given only approximately, resolves to nothing. */
export function processArtificialAnalysisRunCounts(html: string): Map<string, number> {
  const runs = new Map<string, number>();
  const repeatedNames = new Set<string>();
  for (const table of html.match(/<table[\s\S]*?<\/table>/g) ?? []) {
    const headers = tableCells(table, "th");
    const columns = ["Evaluation", "Questions", "Repeats"].map((header) => headers.indexOf(header));
    if (columns.some((column) => column < 0)) continue;
    for (const tableRow of table.match(/<tr[\s\S]*?<\/tr>/g) ?? []) {
      const cells = tableCells(tableRow, "td");
      if (cells.length === 0) continue;
      // Leading cells such as the category span several rows, so the rows after the first omit them.
      const offset = headers.length - cells.length;
      const [name, questions, repeats] = columns.map((column) => cells[column - offset]);
      const questionCount = leadingCount(questions);
      const repeatCount = leadingCount(repeats);
      if (name == null || questionCount == null || repeatCount == null) continue;
      const key = evaluationName(name);
      if (runs.has(key)) repeatedNames.add(key);
      runs.set(key, questionCount * repeatCount);
    }
  }
  for (const name of repeatedNames) runs.delete(name);
  return runs;
}

export function processArtificialAnalysisBenchmarkResourceRows(
  rows: unknown[],
  page: RunCountedPage,
  version: string | null,
): ArtificialAnalysisBenchmarkResourceRow[] {
  if (!scoresVersion(page, version)) return [];
  return rows
    .map((row) => resourceRow(row, page, version))
    .filter((row): row is ArtificialAnalysisBenchmarkResourceRow => row != null)
    .sort((left, right) =>
      `${left.benchmark_key}/${left.model_id}`.localeCompare(
        `${right.benchmark_key}/${right.model_id}`,
      ),
    );
}

/** Artificial Analysis titles an evaluation page "<name>[: subtitle] Benchmark | Artificial Analysis"; the version is the name's last word when that word is a dotted number, with or without a leading `v`: `Terminal-Bench Hard v2.0 Benchmark | Artificial Analysis` → `2.0`. */
export function artificialAnalysisEvaluationVersion(title: string | null): string | null {
  const name =
    title
      ?.replace(/ \| .*$/, "")
      .replace(/:.*$/, "")
      .replace(/ Benchmark$/, "") ?? "";
  return /\sv?(\d+(?:\.\d+)*)$/.exec(name)?.[1] ?? null;
}

/** Builds exact benchmark-resource lookups without collapsing effort observations. */
export function buildArtificialAnalysisResourceLookup(
  rows: ArtificialAnalysisBenchmarkResourceRow[],
): ArtificialAnalysisBenchmarkResourceLookup {
  const rowsByBenchmark = new Map<string, Map<string, ArtificialAnalysisBenchmarkResourceRow>>();
  for (const row of rows) {
    let rowsByModelKey = rowsByBenchmark.get(row.benchmark_key);
    if (rowsByModelKey == null) {
      rowsByModelKey = new Map();
      rowsByBenchmark.set(row.benchmark_key, rowsByModelKey);
    }
    for (const key of resourceRowKeyCandidates(row)) {
      rowsByModelKey.set(key, row);
    }
  }
  return rowsByBenchmark;
}

/** Builds resource lookups whose base-model aliases resolve to the source-default observation. */
export function buildArtificialAnalysisSourceDefaultResourceLookup(
  rows: ArtificialAnalysisBenchmarkResourceRow[],
): ArtificialAnalysisBenchmarkResourceLookup {
  const rowsByBenchmark = new Map(
    [...buildArtificialAnalysisResourceLookup(rows)].map(([benchmarkKey, rowsByModel]) => [
      benchmarkKey,
      new Map(rowsByModel),
    ]),
  );
  const defaultRowsByBenchmark = new Map<
    string,
    Map<string, ArtificialAnalysisBenchmarkResourceRow>
  >();
  for (const row of rows) {
    let defaultRowsByModelKey = defaultRowsByBenchmark.get(row.benchmark_key);
    if (defaultRowsByModelKey == null) {
      defaultRowsByModelKey = new Map();
      defaultRowsByBenchmark.set(row.benchmark_key, defaultRowsByModelKey);
    }
    for (const key of baseModelKeyCandidates(row)) {
      defaultRowsByModelKey.set(key, higherEffortResourceRow(defaultRowsByModelKey.get(key), row));
    }
  }
  for (const row of rows) {
    const rowsByModelKey = rowsByBenchmark.get(row.benchmark_key);
    if (rowsByModelKey == null) {
      continue;
    }
    const defaultRowsByModelKey = defaultRowsByBenchmark.get(row.benchmark_key);
    const defaultModelRow = baseModelKeyCandidates(row).reduce<
      ArtificialAnalysisBenchmarkResourceRow | undefined
    >(
      (defaultRow, key) =>
        higherEffortResourceRow(defaultRow, defaultRowsByModelKey?.get(key) ?? row),
      undefined,
    );
    if (defaultModelRow == null) {
      continue;
    }
    for (const key of resourceRowKeyCandidates(row)) {
      rowsByModelKey.set(key, defaultModelRow);
    }
  }
  for (const [benchmarkKey, defaultRowsByModelKey] of defaultRowsByBenchmark) {
    const rowsByModelKey = rowsByBenchmark.get(benchmarkKey);
    if (rowsByModelKey == null) {
      continue;
    }
    for (const [key, row] of defaultRowsByModelKey) {
      rowsByModelKey.set(key, row);
    }
  }
  return rowsByBenchmark;
}

export function findArtificialAnalysisBenchmarkResourceRow(
  benchmarkKey: string,
  candidateNames: unknown[],
  resourceLookup: ArtificialAnalysisBenchmarkResourceLookup,
): ArtificialAnalysisBenchmarkResourceRow | null {
  const rowsByModelKey = resourceLookup.get(benchmarkKey);
  if (rowsByModelKey == null) {
    return null;
  }
  for (const candidateName of candidateNames) {
    if (typeof candidateName !== "string" || candidateName.length === 0) {
      continue;
    }
    const row = rowsByModelKey.get(normalizeModelToken(candidateName));
    if (row != null) {
      return row;
    }
  }
  return null;
}

/** Version tokens are dropped so a methodology row keeps matching its page across versions: `Terminal-Bench v2.0 Hard` → `Terminal-Bench Hard`. */
function evaluationName(name: string): string {
  return name
    .split(/\s+/)
    .filter((token) => !/^v?\d+(?:\.\d+)*$/.test(token))
    .join(" ");
}

function tableCells(html: string, tag: "td" | "th"): string[] {
  return [...html.matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "g"))].map((match) =>
    stripHtmlTags(match[1] ?? ""),
  );
}

/** A cell's leading whole number with thousands commas, null when the cell opens with anything else such as `~`: `1,198 questions` → `1198`, `~3` → null. */
function leadingCount(cell: string | undefined): number | null {
  const digits = /^\d[\d,]*/.exec(cell ?? "")?.[0];
  return digits == null ? null : Number(digits.replaceAll(",", ""));
}

/** Retry one complete dataset once; a missing dataset is null, which keeps the whole source from advancing freshness, while a complete page on a version other than the scored one completes with no rows. */
async function getCompleteBenchmarkResourceRows(
  page: RunCountedPage,
): Promise<ArtificialAnalysisBenchmarkResourceRow[] | null> {
  for (let attempt = 0; attempt < PAGE_FETCH_ATTEMPTS; attempt += 1) {
    try {
      const html = await fetchSourceText(page.url);
      const models = await getArtificialAnalysisEvaluationModels(page.url, page.evaluation_slug);
      const version = artificialAnalysisEvaluationVersion(artificialAnalysisPageTitle(html));
      const rows = processArtificialAnalysisBenchmarkResourceRows(models, page, version);
      if (rows.length > 0 || !scoresVersion(page, version)) {
        return rows;
      }
    } catch (error) {
      if (error instanceof SourceQueueTimeoutError) break;
    }
  }
  return null;
}

function scoresVersion(page: Pick<RunCountedPage, "version">, version: string | null) {
  return page.version == null || version === page.version;
}

function resourceRow(
  sourceRow: unknown,
  page: RunCountedPage,
  version: string | null,
): ArtificialAnalysisBenchmarkResourceRow | null {
  const row = asRecord(sourceRow);
  const modelSlug = asNonEmptyString(row.slug);
  const creatorRecord = asRecord(row.creator);
  const creatorName =
    asNonEmptyString(creatorRecord.name) ?? asNonEmptyString(row.modelCreatorName);
  const creatorId = asNonEmptyString(creatorRecord.slug) ?? creatorNameSlug(creatorName);
  const fullModelName = asNonEmptyString(row.name);
  const sourceModelName = asNonEmptyString(row.shortName) ?? fullModelName;
  const model = cleanArtificialAnalysisModelName(sourceModelName) ?? modelSlug;
  const reasoningEffort =
    canonicalReasoningEffort(asRecord(row.effort).slug) ??
    parseArtificialAnalysisReasoningEffort(sourceModelName, fullModelName) ??
    reasoningEffortFromSlug(modelSlug, model);
  const score = asFiniteNumber(row[page.score_field ?? "score"]);
  if (
    modelSlug == null ||
    creatorName == null ||
    creatorId == null ||
    model == null ||
    score == null
  ) {
    return null;
  }
  return {
    benchmark_key: page.benchmark_key,
    source_url: page.url,
    benchmark_version: version,
    model_id: `${creatorId}/${modelSlug}`,
    model,
    provider: creatorName,
    provider_id: creatorId,
    reasoning_effort: reasoningEffort,
    score,
    task_run_count: page.task_run_count,
    ...perTaskResources(row, page.task_run_count),
  };
}

/** One evaluation record's amounts per task run: its cost and token totals over `taskRunCount`, and the time that Artificial Analysis already gives per task. */
export function perTaskResources(row: JsonObject, taskRunCount: number) {
  const tokenCounts = asRecord(row.tokenCounts);
  const inputTokens = perTask(asFiniteNumber(tokenCounts.inputTokens), taskRunCount);
  const answerTokens = perTask(asFiniteNumber(tokenCounts.answerTokens), taskRunCount);
  const reasoningTokens = perTask(asFiniteNumber(tokenCounts.reasoningTokens), taskRunCount);
  const outputTokens =
    answerTokens == null && reasoningTokens == null
      ? null
      : (answerTokens ?? 0) + (reasoningTokens ?? 0);
  return {
    cost_per_task_usd: perTask(asFiniteNumber(asRecord(row.evalCost).total), taskRunCount),
    seconds_per_task: asFiniteNumber(row.evalTimePerTask),
    tokens_per_task:
      inputTokens == null || outputTokens == null ? null : inputTokens + outputTokens,
    input_tokens_per_task: inputTokens,
    output_tokens_per_task: outputTokens,
    answer_tokens_per_task: answerTokens,
    reasoning_tokens_per_task: reasoningTokens,
  };
}

/** The provider slug Artificial Analysis would give a creator it lists by name only: lowercased, each run of other characters one hyphen, none at the ends, so `"Meta AI (Llama)"` → `"meta-ai-llama"`. */
export function creatorNameSlug(creatorName: string | null): string | null {
  return creatorName == null
    ? null
    : creatorName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

/** A slug suffix that also ends the display name, as "-max" in "Qwen3.7 Max", names the product rather than an effort. */
function reasoningEffortFromSlug(
  modelSlug: string | null,
  modelName: string | null,
): string | null {
  const effort = modelSlug == null ? null : parseSlugEffort(modelSlug).reasoningEffort;
  const product = normalizeModelToken((modelName ?? "").replace(/\s*\([^()]*\)\s*$/, ""));
  return parseSlugEffort(product).reasoningEffort === effort ? null : effort;
}

function perTask(value: number | null, taskCount: number): number | null {
  return value == null ? null : value / taskCount;
}

function resourceRowKeyCandidates(row: ArtificialAnalysisBenchmarkResourceRow): string[] {
  return [row.model_id, row.model]
    .map(normalizeModelToken)
    .filter((key, index, keys) => key.length > 0 && keys.indexOf(key) === index);
}

function baseModelKeyCandidates(row: ArtificialAnalysisBenchmarkResourceRow): string[] {
  // A row without an effort keeps its suffix, which names the product.
  return resourceRowKeyCandidates(row)
    .map((key) => (row.reasoning_effort == null ? key : parseSlugEffort(key).baseModel))
    .filter((key, index, keys) => key.length > 0 && keys.indexOf(key) === index);
}

function higherEffortResourceRow(
  left: ArtificialAnalysisBenchmarkResourceRow | undefined,
  right: ArtificialAnalysisBenchmarkResourceRow,
): ArtificialAnalysisBenchmarkResourceRow {
  if (left == null) {
    return right;
  }
  return reasoningEffortRank(right.reasoning_effort) > reasoningEffortRank(left.reasoning_effort)
    ? right
    : left;
}
