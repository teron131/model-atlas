/**
 * Gems collected within $2,000 by each AI run on MazeBench's ASCII, no-tools leaderboard.
 *
 * Page source: https://mazebench.com/leaderboard/ai?budget=2k
 * JSON source: https://mazebench.com/data/ai-leaderboards.json
 */

import type {
  BenchmarkObservationPayload,
  BenchmarkObservationRow,
} from "../benchmarks/observation";
import {
  canonicalReasoningEffort,
  modelEffortLabel,
  parseSlugEffort,
} from "../identity/normalization";
import {
  asFiniteNumber,
  asNonEmptyString,
  asRecord,
  type JsonObject,
  nowEpochSeconds,
} from "../runtime";
import { mapWithCompetitionRank } from "./parsing";
import { fetchSourceJson } from "./request-scheduler";
import { newestPooledVersion, pooledVersion } from "./snapshots/policy";

/** The publisher's human-equivalent budget: about 100 hours of a person's time at $20 an hour, in estimated API cost. */
const BUDGET_USD = 2000;

type MazeBenchBoard = {
  /** Position in the manifest's board list, which each run in a data part refers to. */
  index: number;
  gemTotal: number;
  partUrls: URL[];
};

/** A run's state at the budget: its latest state when it spent less, else its last recorded state within it. */
type MazeBenchRun = {
  model: string;
  reasoning: string | null;
  gems: number;
  costUsd: number;
  seconds: number | null;
  tokens: number | null;
  startedAt: string | null;
  /** The benchmark release the run played, such as `1.1`. */
  release: string | null;
  /** The engine and world patch within that release, such as `v1.1.87`. */
  runVersion: string | null;
  harness: string | null;
};

/** Fetch the manifest, then its data parts one at a time: each part parses to tens of megabytes of replay data around a few dozen runs, so only the runs are kept between requests. */
export async function getMazeBenchStats(sourceUrl: string): Promise<BenchmarkObservationPayload> {
  const board = scoredBoard(await fetchSourceJson(sourceUrl), sourceUrl);
  if (board == null) return { fetched_at_epoch_seconds: null, data: [] };
  const runs: MazeBenchRun[] = [];
  for (const partUrl of board.partUrls) {
    runs.push(...boardRuns(await fetchSourceJson(partUrl), board.index));
  }
  const data = mazeBenchRows(runs, board.gemTotal, sourceUrl);
  return {
    fetched_at_epoch_seconds: data.length > 0 ? nowEpochSeconds() : null,
    data,
  };
}

/**
 * Score each run on the ASCII, no-tools board by the gems it had collected within the budget, as a share of the leaderboard's gem total, reproducing the leaderboard's $2,000 view.
 * A run without a cost cannot be placed under the budget and is left out. A manifest without that board or without a gem total yields no rows, so a changed layout keeps the cached rows.
 */
export function processMazeBenchLeaderboard(
  manifest: unknown,
  parts: readonly unknown[],
  sourceUrl: string,
): BenchmarkObservationRow[] {
  const board = scoredBoard(manifest, sourceUrl);
  if (board == null) return [];
  return mazeBenchRows(
    parts.flatMap((part) => boardRuns(part, board.index)),
    board.gemTotal,
    sourceUrl,
  );
}

function scoredBoard(manifest: unknown, sourceUrl: string): MazeBenchBoard | null {
  const { leaderboards, axis, parts } = asRecord(manifest);
  const index = Array.isArray(leaderboards)
    ? leaderboards.findIndex((value) => {
        const board = asRecord(value);
        return board.mode === "ascii" && board.tools === false;
      })
    : -1;
  const gemTotal = asFiniteNumber(asRecord(axis).gems_max);
  if (index === -1 || gemTotal == null || gemTotal <= 0) return null;
  const origin = new URL(sourceUrl).origin;
  const partUrls = (Array.isArray(parts) ? parts : []).flatMap((path) => {
    if (typeof path !== "string") return [];
    const url = new URL(path, sourceUrl);
    return url.origin === origin ? [url] : [];
  });
  return { index, gemTotal, partUrls };
}

function boardRuns(part: unknown, boardIndex: number): MazeBenchRun[] {
  const entries = asRecord(part).entries;
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((value) => {
    const record = asRecord(value);
    const run = record.board === boardIndex ? parseRun(asRecord(record.entry)) : null;
    return run == null ? [] : [run];
  });
}

function parseRun(entry: JsonObject): MazeBenchRun | null {
  const model = asNonEmptyString(entry.model);
  const version = asRecord(entry.benchmark_version);
  const state = stateAtBudget(entry);
  if (model == null || state == null) return null;
  return {
    model,
    reasoning: canonicalReasoningEffort(entry.reasoning),
    ...state,
    startedAt: asNonEmptyString(entry.created_at),
    release: asNonEmptyString(version.benchmark_release),
    runVersion: asNonEmptyString(version.label),
    harness: asNonEmptyString(entry.harness),
  };
}

/**
 * A run that spent more than the budget is cut at its last recorded state within it, where the score stays until the next recorded response.
 * An estimated progress series counts only when the publisher verified its state at this budget.
 */
function stateAtBudget(
  entry: JsonObject,
): Pick<MazeBenchRun, "gems" | "costUsd" | "seconds" | "tokens"> | null {
  const costUsd = asFiniteNumber(entry.cost_usd);
  const gems = asFiniteNumber(entry.gems);
  if (costUsd == null || costUsd < 0 || gems == null || gems < 0) return null;
  if (costUsd <= BUDGET_USD) {
    return {
      gems,
      costUsd,
      seconds: seconds(entry.time_spent_ms),
      tokens: asFiniteNumber(entry.total_tokens),
    };
  }

  const series = asRecord(entry.series);
  const performance = Array.isArray(series.performance) ? series.performance.map(asRecord) : [];
  if (
    series.performance_estimated === true &&
    asRecord(series.verified_score_checkpoints).cost_usd !== BUDGET_USD
  ) {
    return null;
  }
  const firstOver = performance.findIndex(
    (point) => (asFiniteNumber(point.cost_usd) ?? 0) > BUDGET_USD,
  );
  if (firstOver < 1) return null;
  const last = performance[firstOver - 1]!;
  const lastCostUsd = asFiniteNumber(last.cost_usd);
  const lastGems = asFiniteNumber(last.gems);
  const lastAction = asFiniteNumber(last.action);
  if (lastCostUsd == null || lastGems == null || lastAction == null) return null;
  const timed = (Array.isArray(series.time) ? series.time.map(asRecord) : [])
    .filter((point) => (asFiniteNumber(point.action) ?? Infinity) <= lastAction)
    .at(-1);
  return {
    gems: lastGems,
    costUsd: lastCostUsd,
    seconds: seconds(timed?.time_spent_ms),
    tokens: asFiniteNumber(last.total_tokens),
  };
}

function seconds(milliseconds: unknown): number | null {
  const value = asFiniteNumber(milliseconds);
  return value == null ? null : Math.round(value / 1000);
}

/** The leaderboard ranks runs from every release of one major version together, so they pool under that major version; runs of an earlier major version, or of no release, are left out. */
function mazeBenchRows(
  runs: readonly MazeBenchRun[],
  gemTotal: number,
  sourceUrl: string,
): BenchmarkObservationRow[] {
  const version = newestPooledVersion(
    runs.map((run) => run.release),
    "major",
  );
  if (version == null) return [];
  return mapWithCompetitionRank(
    runs
      .filter((run) => pooledVersion(run.release, "major")?.label === version)
      .sort((a, b) => b.gems - a.gems),
    (run) => run.gems,
    (run, rank): BenchmarkObservationRow => {
      // Some slugs repeat the run's effort, which is not part of the model's name.
      const slug = parseSlugEffort(run.model);
      const baseModel =
        slug.reasoningEffort != null && slug.reasoningEffort === run.reasoning
          ? slug.baseModel
          : run.model;
      return {
        benchmark_key: "mazebench",
        source_url: sourceUrl,
        model_id: null,
        model: modelEffortLabel(baseModel, run.reasoning),
        base_model: baseModel,
        reasoning_effort: run.reasoning,
        model_creator: null,
        rank,
        canonical_value: Number((run.gems / gemTotal).toFixed(6)),
        observed_at: run.startedAt,
        metadata: {
          benchmark_version: version,
          ...(run.runVersion == null ? {} : { run_version: run.runVersion }),
          ...(run.harness == null ? {} : { harness: run.harness }),
          // The run's totals at the budget, kept as evidence; the benchmark has no resource policy, so they stay out of Speed and Value.
          run_cost_usd: run.costUsd,
          ...(run.seconds == null ? {} : { run_seconds: run.seconds }),
          ...(run.tokens == null ? {} : { run_tokens: run.tokens }),
        },
      };
    },
  );
}
