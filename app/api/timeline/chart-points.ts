/** Project the published index and leaderboard into Timeline's chart response without refitting the scale. */

import { providerIdentityKey } from "../../../src/model-atlas/identity/provider";
import { groupBy } from "../../../src/model-atlas/runtime";
import { strongestModelVariants } from "../../../src/model-atlas/stats/model-variants";
import { modelDisplayExclusion } from "../../../src/model-atlas/stats/model-visibility";
import type { ModelAtlasModel } from "../../../src/model-atlas/stats/types";
import { anchorTimeline } from "../../../src/model-atlas/timeline/calibration";
import { capabilityModelId } from "../../../src/model-atlas/timeline/capability";
import { timelineCoverage } from "../../../src/model-atlas/timeline/coverage";
import type { HistoricalDataset, HistoricalModel } from "../../../src/model-atlas/timeline/schemas";
import { timelineModelName, type TimelinePoint } from "../../dashboard/graphs/timeline/chart-data";

const TIMELINE_START_DATE = "2023-03-14";

/** Choose one placed configuration per family before excluding hidden models, scores below 70 and releases before the chart starts. */
export function timelineChartPoints(
  data: HistoricalDataset,
  models: readonly ModelAtlasModel[],
): TimelinePoint[] {
  // A model without a catalog ID has no Timeline position, as the dataset build also skips it.
  const listed = new Map<string, number>();
  for (const model of models) {
    if (model.id) listed.set(capabilityModelId(model), model.scores.intelligence_score);
  }
  const calibration = data.prepared?.calibrations.intelligence;
  if (!calibration || !data.displayAnchors) throw new Error("Missing published calibration.");
  const scores = anchorTimeline(calibration, data, data.displayAnchors, "intelligence");
  const coverage = timelineCoverage(data, "intelligence", calibration.estimates);
  const estimates = new Map(calibration.estimates.map((estimate) => [estimate.modelId, estimate]));
  return modelRepresentatives(
    data.models.map((model) => ({
      ...model,
      listedScore: listed.get(model.id) ?? null,
      representativeScore: estimates.get(model.id)?.value ?? null,
    })),
  )
    .flatMap((model) => {
      const score = scores.get(model.id);
      const estimate = estimates.get(model.id);
      if (
        score == null ||
        score < 70 ||
        !estimate ||
        !model.releaseDate ||
        model.releaseDate < TIMELINE_START_DATE ||
        modelDisplayExclusion(model) != null
      )
        return [];
      return [
        {
          id: model.id,
          name: timelineModelName(model),
          provider: providerIdentityKey(model.provider),
          releaseDate: model.releaseDate,
          score,
          coverage: coverage.get(model.id)?.fraction ?? null,
          indexOnly: estimate.indexOnly && !estimate.reference,
        },
      ];
    })
    .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate) || b.score - a.score);
}

type Candidate = HistoricalModel & {
  /** The configuration's leaderboard Intelligence score, `null` when the leaderboard does not list it. */
  listedScore: number | null;
  /** The configuration's Timeline estimate, `null` when the Timeline cannot place it. */
  representativeScore: number | null;
};

/**
 * Prefer the leaderboard's strongest placed effort so an unlisted configuration with sparse evidence cannot represent a listed family.
 * Otherwise rank by Timeline estimate, preferring current placements and applying the same default-effort rule in both cases.
 */
export function modelRepresentatives<T extends Candidate>(models: T[]): T[] {
  const families = groupBy(models, (model) => model.family);
  return [...families.values()].map((variants) => {
    const scored = variants.filter((model) => model.representativeScore != null);
    const listed = scored.filter((model) => model.listedScore != null);
    const current = scored.filter((model) => model.current);
    const candidates = listed.length ? listed : current.length ? current : variants;
    return strongestModelVariants(
      candidates.map((model) => ({
        id: model.id,
        name: model.name,
        reasoning_effort: model.effort,
        model,
        scores: {
          intelligence_score: listed.length
            ? model.listedScore!
            : (model.representativeScore ?? -Infinity),
        },
      })),
    )[0]!.model;
  });
}
