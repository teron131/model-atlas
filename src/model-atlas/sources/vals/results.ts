/**
 * Benchmark leaderboard results from Vals AI.
 *
 * Page source: https://www.vals.ai/benchmarks
 */

import type { BenchmarkObservationLoader } from "../../benchmarks/factory";
import type {
  BenchmarkObservationMetadata,
  BenchmarkObservationPayload,
  BenchmarkObservationRow,
} from "../../benchmarks/observation";
import { canonicalReasoningEffort, modelEffortLabel } from "../../identity/normalization";
import {
  asFiniteNumber,
  asNonEmptyString,
  asRecord,
  nowEpochSeconds,
  stableJson,
} from "../../runtime";
import { percentToUnitScore } from "../parsing";
import { getValsBenchmarkView, parseValsBenchmarkView, type ValsBenchmarkView } from "./view";

/** Thinking Machines models take a numeric effort, which Vals records verbatim; these are its named presets. */
const THINKING_MACHINES_EFFORT_PRESETS: Readonly<Record<string, string>> = {
  "0": "none",
  "0.1": "minimal",
  "0.2": "low",
  "0.7": "medium",
  "0.9": "high",
  "0.99": "xhigh",
};

/** Released names for the models whose Vals id keeps a pre-release or build codename after Vals' own pages show the release. */
const RELEASED_MODEL_SLUGS: Readonly<Record<string, string>> = {
  "google/cobalt-c-high-1p00": "gemini-4-neon",
  "thinkingmachines/inkling-mini-1117": "inkling-2-mini",
};

type ValsBenchmarkDefinition = Omit<
  Extract<BenchmarkObservationLoader, { kind: "vals" }>,
  "kind"
> & {
  benchmarkKey: string;
  /** Pins one version where another source's suite must match; omitted, the page's current version is used. */
  version?: string;
};

/** A page without usable rows yields an empty payload; a failed request or a page without its benchmark JSON rejects. */
export async function getValsBenchmarkStats(
  definition: ValsBenchmarkDefinition,
): Promise<BenchmarkObservationPayload> {
  const view = await getValsBenchmarkView(definition.sourceUrl);
  const data = processValsBenchmarkView(view, definition);
  return { fetched_at_epoch_seconds: data.length > 0 ? nowEpochSeconds() : null, data };
}

/** Emit only canonical, score-eligible Vals rows, each tagged with the page's published version. */
export function processValsBenchmarkView(
  value: unknown,
  definition: ValsBenchmarkDefinition,
): BenchmarkObservationRow[] {
  const view = parseValsBenchmarkView(value);
  if (
    view == null ||
    (definition.version != null && asNonEmptyString(view.metadata.version) !== definition.version)
  )
    return [];
  return Object.entries(view.tasks).flatMap(([task, models]) =>
    Object.entries(models)
      .flatMap(([modelId, value]) => {
        const row = scoreRow(definition, view, task, modelId, value);
        return row == null ? [] : [row];
      })
      .sort(
        (left, right) =>
          right.canonical_value - left.canonical_value ||
          (left.model_id ?? "").localeCompare(right.model_id ?? ""),
      )
      .map((row, index) => ({ ...row, rank: index + 1 })),
  );
}

/** A catalog task change invalidates cached Vals observations before they reach model assignment. */
export function valsBenchmarkCacheMatches(
  rows: readonly BenchmarkObservationRow[],
  canonicalTask: string,
): boolean {
  return rows.every((row) => row.metadata.task === canonicalTask);
}

function scoreRow(
  definition: ValsBenchmarkDefinition,
  view: ValsBenchmarkView,
  task: string,
  modelId: string,
  value: Record<string, unknown>,
): BenchmarkObservationRow | null {
  const canonicalValue = percentToUnitScore(value.accuracy);
  if (canonicalValue == null || modelId.length === 0 || task !== definition.canonicalTask) {
    return null;
  }
  // A board that runs several efforts of one model keys each row `provider/model::effort` and names the model in `model_key`.
  const baseModel = valsModelSlug(asNonEmptyString(value.model_key) ?? modelId);
  const reasoningEffort = valsReasoningEffort(modelId, value);
  const metadata: BenchmarkObservationMetadata = { source_result_json: stableJson(value) };
  const perTask = definition.costAndLatencyPerTask !== false;
  const costPerTask = perTask ? asFiniteNumber(value.cost_per_test) : null;
  const secondsPerTask = perTask ? asFiniteNumber(value.latency) : null;
  const tokens = valsTokensPerTask(value);
  // A board that publishes no standard errors fills every row's `stderr` with 0.
  const scoreStandardError =
    view.metadata.show_stderr === false ? null : percentToUnitScore(value.stderr);
  if (secondsPerTask != null) metadata.seconds_per_task = secondsPerTask;
  if (tokens.input != null) metadata.input_tokens_per_task = tokens.input;
  if (tokens.output != null) metadata.output_tokens_per_task = tokens.output;
  if (scoreStandardError != null) metadata.score_standard_error = scoreStandardError;
  for (const [key, metadataValue] of [
    ["task", task],
    ["benchmark_version", asNonEmptyString(view.metadata.version)],
    ["dataset_type", asNonEmptyString(view.metadata.dataset_type)],
    ["runner", asNonEmptyString(view.metadata.runner)],
    ["mode", asNonEmptyString(view.metadata.mode)],
    ["harness", asNonEmptyString(value.harness)],
  ] as const) {
    if (metadataValue != null) metadata[key] = metadataValue;
  }
  return {
    benchmark_key: definition.benchmarkKey,
    source_url: definition.sourceUrl,
    model_id: modelId,
    model: modelEffortLabel(baseModel, reasoningEffort),
    base_model: baseModel,
    reasoning_effort: reasoningEffort,
    model_creator: asNonEmptyString(value.provider),
    rank: null,
    canonical_value: canonicalValue,
    ...(costPerTask == null ? {} : { cost: costPerTask }),
    ...(tokens.input == null || tokens.output == null
      ? {}
      : { tokens_per_task: tokens.input + tokens.output }),
    observed_at: asNonEmptyString(view.metadata.updated),
    metadata,
  };
}

/** Vals totals a run's tokens over the tasks it measured, input counting cache reads and writes and output counting reasoning; older rows give per-task averages instead. */
function valsTokensPerTask(value: Record<string, unknown>): {
  input: number | null;
  output: number | null;
} {
  const measured = asFiniteNumber(value.token_tasks_measured);
  if (measured == null || measured <= 0) {
    return {
      input: asFiniteNumber(value.avg_input_tokens),
      output: asFiniteNumber(value.avg_output_tokens),
    };
  }
  const totals = asRecord(value.token_totals);
  const perTask = (total: unknown) => {
    const amount = asFiniteNumber(total);
    return amount == null ? null : amount / measured;
  };
  return { input: perTask(totals.input_tokens), output: perTask(totals.output_tokens) };
}

/** Vals reports a run's effort as `reasoning_effort`, or `compute_effort` for models that take a compute setting. */
export function valsReasoningEffort(
  modelId: string,
  result: Record<string, unknown>,
): string | null {
  const value = result.reasoning_effort ?? result.compute_effort;
  const preset =
    modelId.startsWith("thinkingmachines/") && typeof value === "string"
      ? THINKING_MACHINES_EFFORT_PRESETS[value]
      : undefined;
  return preset ?? canonicalReasoningEffort(value);
}

/** Vals model IDs are provider paths; the last segment names the model unless it is a codename. */
export function valsModelSlug(modelId: string): string {
  return RELEASED_MODEL_SLUGS[modelId] ?? modelId.split("/").at(-1) ?? modelId;
}
