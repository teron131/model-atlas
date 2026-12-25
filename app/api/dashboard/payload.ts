/** What the dashboard's own feed carries: the display snapshot without what no dashboard consumer reads. The public slices never change with it. */

import type { BenchmarkObservationEvidenceRow } from "../../../src/model-atlas/benchmarks/observation";
import type { ModelAtlasModel, ModelAtlasPayload } from "../../../src/model-atlas/stats/types";
import { providerLogo } from "../../dashboard/shared/provider-theme";

const DASHBOARD_OBSERVATION_METADATA_KEYS = [
  "observation_role",
  "fusion_collapsed",
  "cost",
  "seconds_per_task",
  "tokens_per_task",
  "output_tokens_per_task",
] as const;

/**
 * Keep complete model and benchmark evidence for immediate rendering without shipping ingestion diagnostics that no dashboard consumer reads.
 *
 * A model's logo is the URL of its provider's icon file where the app serves one, as the dashboard draws it, and the snapshot's embedded image otherwise.
 * The URL is absolute when `siteOrigin` is given, so a caller on another host can load it, and relative to the site without it.
 * Repeating one embedded image per model would make up most of the compressed response.
 */
export function dashboardJsonPayload(
  payload: ModelAtlasPayload,
  siteOrigin = "",
): ModelAtlasPayload {
  const {
    benchmark_observations: observations,
    metadata: { source_health: _sourceHealth, ...metadata },
    ...leaderboard
  } = payload;
  const dashboard = {
    ...leaderboard,
    metadata,
    models: dashboardModels(leaderboard.models, siteOrigin),
  };
  if (observations == null) return dashboard;
  return {
    ...dashboard,
    benchmark_observations: Object.fromEntries(
      Object.entries(observations).map(([key, rows]) => [key, rows.map(dashboardObservation)]),
    ),
  };
}

export function dashboardModels(models: readonly ModelAtlasModel[], siteOrigin: string) {
  return models.map((model) => {
    const iconPath = providerLogo(model.provider);
    return iconPath ? { ...model, logo: `${siteOrigin}${iconPath}` } : model;
  });
}

/** Combined rows arrive as whole crosswalk rows, so only the evidence fields the row type declares are published. */
function dashboardObservation(
  row: BenchmarkObservationEvidenceRow,
): BenchmarkObservationEvidenceRow {
  const evidence = {
    model_id: row.model_id,
    model: row.model,
    base_model: row.base_model,
    reasoning_effort: row.reasoning_effort,
    canonical_value: row.canonical_value,
    cost: row.cost,
    tokens_per_task: row.tokens_per_task,
    observed_at: row.observed_at,
    task_run_count: row.task_run_count,
    total_cost_usd: row.total_cost_usd,
    total_tokens: row.total_tokens,
  };
  const { metadata } = row;
  if (metadata == null) return evidence;
  return {
    ...evidence,
    metadata: Object.fromEntries(
      DASHBOARD_OBSERVATION_METADATA_KEYS.filter((field) => Object.hasOwn(metadata, field)).map(
        (field) => [field, metadata[field]!],
      ),
    ),
  };
}
