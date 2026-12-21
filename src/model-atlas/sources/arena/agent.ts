/**
 * Arena Agent results from Arena's official dataset.
 * The leaderboard page is not read: it ranks by an index on another scale, so its scores cannot mix with the dataset's Net Improvement.
 *
 * Dataset source: https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/viewer/agent/latest
 */

import { normalizeModelToken } from "../../identity/normalization";
import { providerIdentityKey } from "../../identity/provider";
import { asFiniteNumber, asNonEmptyString, nowEpochSeconds } from "../../runtime";
import {
  ARENA_AGENT_DATASET_URL,
  arenaBoardNames,
  arenaDatasetIdentity,
  fetchArenaDataset,
} from "./dataset";

export type ArenaAgentModelScoreRow = {
  source_url: string;
  observed_at: string | null;
  rank: number;
  contender_name: string;
  model: string;
  base_model: string;
  reasoning_effort: string | null;
  organization: string;
  score: number;
  /** Median over tasks, like the output tokens; null where Arena publishes none. */
  cost_per_task_usd: number | null;
  output_tokens_per_task: number | null;
};

type ArenaAgentPayload = {
  fetched_at_epoch_seconds: number | null;
  data: ArenaAgentModelScoreRow[];
};

export async function getArenaAgentStats(): Promise<ArenaAgentPayload> {
  const data = processArenaAgentDatasetRows(await fetchArenaDataset("agent"));
  return { fetched_at_epoch_seconds: data.length > 0 ? nowEpochSeconds() : null, data };
}

/** A row that lacks a resource column altogether rejects the refresh, so a renamed column cannot quietly drop every cost. */
export function processArenaAgentDatasetRows(
  values: Record<string, unknown>[],
): ArenaAgentModelScoreRow[] {
  const rows: ArenaAgentModelScoreRow[] = [];
  const identities = new Set<string>();
  const overall = values.filter((value) => value.category === "overall");
  const boardNames = arenaBoardNames(overall);
  for (const value of overall) {
    const model = asNonEmptyString(value.model_name);
    const organization = asNonEmptyString(value.organization);
    const score = asFiniteNumber(value.score);
    const rank = asFiniteNumber(value.rank);
    const observedAt = asNonEmptyString(value.leaderboard_publish_date);
    if (
      model == null ||
      organization == null ||
      score == null ||
      rank == null ||
      !Number.isInteger(rank) ||
      rank < 1 ||
      value.cost_per_task_p50 === undefined ||
      value.output_tokens_per_task_p50 === undefined ||
      !/^\d{4}-\d{2}-\d{2}$/.test(observedAt ?? "")
    )
      throw new Error("Invalid Arena Agent dataset row");
    const identity = arenaDatasetIdentity(model, boardNames);
    const key = `${providerIdentityKey(organization)}|${normalizeModelToken(identity.baseModel)}|${identity.reasoningEffort ?? ""}`;
    if (identity.unknown || identities.has(key))
      throw new Error("Ambiguous Arena Agent dataset identity");
    identities.add(key);
    rows.push({
      source_url: ARENA_AGENT_DATASET_URL,
      observed_at: observedAt,
      rank,
      contender_name: `dataset:${organization}:${model}`,
      model,
      base_model: identity.baseModel,
      reasoning_effort: identity.reasoningEffort,
      organization,
      score,
      cost_per_task_usd: asFiniteNumber(value.cost_per_task_p50),
      output_tokens_per_task: asFiniteNumber(value.output_tokens_per_task_p50),
    });
  }
  return rows;
}
