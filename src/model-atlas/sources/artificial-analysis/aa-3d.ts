/**
 * AA-3D Elo ratings and per-task resources from Artificial Analysis.
 * Its methodology table lists no runs for AA-3D, so the catalog sets the count that the totals divide by.
 *
 * Page source: https://artificialanalysis.ai/evaluations/aa-3d
 */

import { BENCHMARK_RESOURCE_PROFILES } from "../../benchmarks/catalog";
import type {
  BenchmarkObservationPayload,
  BenchmarkObservationRow,
} from "../../benchmarks/observation";
import { parseModelEffort } from "../../identity/normalization";
import { standardErrorFrom95Interval } from "../../math-utils";
import { asFiniteNumber, asNonEmptyString, type JsonObject, nowEpochSeconds } from "../../runtime";
import { fetchSourceText } from "../request-scheduler";
import { artificialAnalysisEvaluationVersion, perTaskResources } from "./benchmark-resources";
import {
  cleanArtificialAnalysisModelName,
  parseArtificialAnalysisReasoningEffort,
} from "./model-labels";
import { artificialAnalysisPageTitle, getArtificialAnalysisEvaluationModels } from "./page-data";

export async function getAa3dStats(sourceUrl: string): Promise<BenchmarkObservationPayload> {
  const [html, models] = await Promise.all([
    fetchSourceText(sourceUrl),
    getArtificialAnalysisEvaluationModels(sourceUrl, "aa-3d"),
  ]);
  const version = artificialAnalysisEvaluationVersion(artificialAnalysisPageTitle(html));
  const data = processAa3dRows(models, version, sourceUrl);
  return { fetched_at_epoch_seconds: data.length === 0 ? null : nowEpochSeconds(), data };
}

/** A version other than the one the run count belongs to keeps its ratings and carries no resources. */
export function processAa3dRows(
  rows: JsonObject[],
  version: string | null,
  sourceUrl: string,
): BenchmarkObservationRow[] {
  const { taskRunCount, version: countedVersion } = BENCHMARK_RESOURCE_PROFILES.aa_3d;
  return rows
    .flatMap((row) => {
      const slug = asNonEmptyString(row.slug);
      const label = asNonEmptyString(row.shortName);
      const elo = asFiniteNumber(row.score);
      const standardError = standardErrorFrom95Interval(row.lower95ci, row.upper95ci);
      const resources = version === countedVersion ? perTaskResources(row, taskRunCount) : null;
      return slug == null || label == null || elo == null
        ? []
        : [{ slug, label, elo, standardError, resources }];
    })
    .sort((left, right) => right.elo - left.elo)
    .map(({ slug, label, elo, standardError, resources }, index) => {
      const model = cleanArtificialAnalysisModelName(label) ?? label;
      const parsedModel = parseModelEffort(model);
      return {
        benchmark_key: "aa_3d",
        source_url: sourceUrl,
        model_id: slug,
        model,
        base_model: parsedModel.baseModel,
        reasoning_effort:
          parseArtificialAnalysisReasoningEffort(label) ?? parsedModel.reasoningEffort,
        model_creator: null,
        rank: index + 1,
        canonical_value: elo,
        cost: resources?.cost_per_task_usd ?? null,
        tokens_per_task: resources?.tokens_per_task ?? null,
        observed_at: null,
        metadata: {
          ...(version == null ? {} : { benchmark_version: version }),
          score_standard_error: standardError,
          seconds_per_task: resources?.seconds_per_task ?? null,
          input_tokens_per_task: resources?.input_tokens_per_task ?? null,
          output_tokens_per_task: resources?.output_tokens_per_task ?? null,
        },
      };
    });
}
