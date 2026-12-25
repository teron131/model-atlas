/**
 * Human preference ratings for videos that models render by writing code, from Higgsfield Arena's overall Code to Video board.
 *
 * Page source: https://higgsfield.ai/arena?board=llm
 * JSON source: https://fnf-api-gw.higgsfield.ai/fnf-arena/leaderboard?category=llm
 */

import type {
  BenchmarkObservationPayload,
  BenchmarkObservationRow,
} from "../benchmarks/observation";
import { withClaudeFamily } from "../identity/claude";
import { parseModelEffort } from "../identity/normalization";
import { asFiniteNumber, asNonEmptyString, asRecord, nowEpochSeconds } from "../runtime";
import { fetchSourceJson } from "./request-scheduler";

/** The marks Higgsfield puts on a model whose rating is not a settled public result. */
const UNSETTLED_FLAGS = ["provisional", "hidden", "on_trial", "is_internal"] as const;

export async function getHiggsfieldStats(sourceUrl: string): Promise<BenchmarkObservationPayload> {
  const data = processHiggsfieldLeaderboard(await fetchSourceJson(sourceUrl), sourceUrl);
  return { fetched_at_epoch_seconds: data.length > 0 ? nowEpochSeconds() : null, data };
}

/** A board that Higgsfield marks as not comparable yields no rows, because votes no longer connect all of its models on one scale. */
export function processHiggsfieldLeaderboard(
  payload: unknown,
  sourceUrl: string,
): BenchmarkObservationRow[] {
  const board = asRecord(payload);
  if (board.comparable !== true || !Array.isArray(board.models)) return [];
  // `2026-12-24T18:49:27.236344Z` → `2026-12-24`.
  const observedAt = asNonEmptyString(board.updated_at)?.slice(0, 10) ?? null;
  return board.models.flatMap((value) => {
    const entry = asRecord(value);
    const name = asNonEmptyString(entry.name);
    const rating = asFiniteNumber(entry.rating);
    if (name == null || rating == null || UNSETTLED_FLAGS.some((flag) => entry[flag] === true)) {
      return [];
    }
    const model = withClaudeFamily(name);
    const { baseModel, reasoningEffort } = parseModelEffort(model);
    return [
      {
        benchmark_key: "higgsfield_code_to_video",
        source_url: sourceUrl,
        model_id: null,
        model,
        base_model: baseModel,
        reasoning_effort: reasoningEffort,
        model_creator: asNonEmptyString(entry.provider),
        rank: asFiniteNumber(entry.rank),
        canonical_value: rating,
        observed_at: observedAt,
        metadata: {
          votes: asFiniteNumber(entry.votes),
          // Higgsfield does not state the interval's confidence level, so it is not converted to a standard error.
          rating_lower: asFiniteNumber(entry.ci_low),
          rating_upper: asFiniteNumber(entry.ci_high),
        },
      },
    ];
  });
}
