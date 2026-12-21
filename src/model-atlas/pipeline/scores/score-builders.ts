/** Build each variant's evidence and benchmark means, then blend Intelligence and Agentic across the population before resource scoring and admission. */

import { modelCalibrationWeights } from "../../benchmarks/calibration-population";
import type { BenchmarkCapability, BenchmarkGroup } from "../../benchmarks/factory";
import {
  isAggregateIndex,
  qualityIndexBreadths,
  reportedIndexBenchmarkCount,
  reportedIndexBenchmarkNames,
} from "../../benchmarks/index-policy";
import { benchmarkAllocation, benchmarkKeyNamed, benchmarkValue } from "../../benchmarks/registry";
import { countsTowardIntelligence, type ScoringConfig } from "../../config/stage";
import { canonicalModelKey } from "../../identity/normalization";
import {
  clamp01,
  meanOfFinite,
  weightedMeanOfFinite,
  weightedQuantileFunction,
  weightedQuantileRanker,
  type WeightedValue,
} from "../../math-utils";
import { asRecord, groupBy } from "../../runtime";
import type { ModelAtlasCandidate, ModelAtlasEvidenceSupport } from "../model-types";
import { clampScore, evidenceRetentionFactor } from "./normalization";
import { fitPairwiseQualityScores } from "./pairwise-quality";
import {
  effortQualityKey,
  normalizedQualityBenchmarkValue,
  type QualityScoringContext,
} from "./quality-context";

type BenchmarkScoreInput = {
  key: string;
  value: number | null;
  evidenceFactor: number;
  observed: boolean;
  weight: number;
  index: { reportedCount: number | null; namedComponents: (string | null)[] } | null;
};

/** Indexes are calibrated against the frontier mean before the pairwise blend, separately for each capability. Agentic selects no baseline benchmarks, so its `baseline` is always null. */
export type QualityScoreParts = {
  frontier: number | null;
  baseline: number | null;
  taskWeight: number;
  indexes: { key: string; value: number; weight: number }[];
  retention: number;
};

type PreparedQualityScores = {
  candidate: ModelAtlasCandidate;
  scoreParts: Record<BenchmarkCapability, QualityScoreParts>;
  evidenceSupport: ModelAtlasEvidenceSupport;
};

export type BenchmarkAdjustments = {
  imputedFactors?: ReadonlyMap<string, number>;
  weightMultipliers?: ReadonlyMap<string, number>;
};

export function prepareQualityScores(
  candidate: ModelAtlasCandidate,
  config: ScoringConfig,
  context: QualityScoringContext,
  adjustments: BenchmarkAdjustments = {},
): PreparedQualityScores {
  const capabilityParts = (capability: BenchmarkCapability) => {
    const inputs = benchmarkScoreInputs(candidate, capability, config, context, adjustments);
    return qualityScoreParts(inputs, config);
  };
  const intelligence = capabilityParts("intelligence");
  const agentic = capabilityParts("agentic");
  return {
    candidate,
    scoreParts: { intelligence: intelligence.parts, agentic: agentic.parts },
    evidenceSupport: {
      intelligence: intelligence.evidenceSupport,
      agentic: agentic.evidenceSupport,
      speed: null,
      value: null,
    },
  };
}

/** Intelligence requires every positively weighted group. Agentic can use a calibrated index even without a frontier mean of its own. */
export function blendQualityScores(
  variants: readonly PreparedQualityScores[],
  config: ScoringConfig,
) {
  const frontier = pairwiseGroupMeans(variants, "frontier", config);
  const baseline = pairwiseGroupMeans(variants, "baseline", config);
  const intelligenceIndexes = frontierScaledIndexes(variants, "intelligence");
  const agenticIndexes = frontierScaledIndexes(variants, "agentic");
  const weights = config.intelligenceGroupWeights;
  return variants.map(({ candidate, scoreParts, evidenceSupport }, index) => {
    const frontierMean = frontier[index];
    const baselineMean = baseline[index];
    const intelligenceMean =
      (weights.frontier > 0 && frontierMean == null) ||
      (weights.baseline > 0 && baselineMean == null)
        ? null
        : weights.frontier * (frontierMean ?? 0) + weights.baseline * (baselineMean ?? 0);
    return {
      ...candidate,
      component_scores: {
        intelligence_score:
          intelligenceMean == null
            ? null
            : retainedScore(scoreParts.intelligence, intelligenceMean, intelligenceIndexes[index]!),
        agentic_score: retainedScore(
          scoreParts.agentic,
          scoreParts.agentic.frontier,
          agenticIndexes[index]!,
        ),
      },
      confidence: evidenceSupport,
    };
  });
}

/** Count observed benchmarks without allowing imputed values to satisfy admission. */
export function observedBenchmarkCount(model: unknown, keys: readonly string[]): number {
  const modelRecord = asRecord(model);
  return keys.reduce((count, key) => count + (benchmarkValue(modelRecord, key) != null ? 1 : 0), 0);
}

function benchmarkScoreInputs(
  model: ModelAtlasCandidate,
  capability: BenchmarkCapability,
  config: ScoringConfig,
  context: QualityScoringContext,
  { imputedFactors, weightMultipliers }: BenchmarkAdjustments,
): BenchmarkScoreInput[] {
  const keys =
    capability === "intelligence" ? config.intelligenceBenchmarkKeys : config.agenticBenchmarkKeys;
  const estimates = context.effortQualityEstimates?.get(effortQualityKey(model, capability));
  const inputs: BenchmarkScoreInput[] = [];
  for (const key of keys) {
    if (capability === "intelligence" && !countsTowardIntelligence(key, config)) continue;
    const weight =
      benchmarkAllocation(key, capability, config.benchmarkPortfolio) *
      (weightMultipliers?.get(key) ?? 1);
    if (!(weight > 0)) continue;

    const observed = benchmarkValue(model, key);
    inputs.push({
      key,
      value:
        observed == null
          ? (estimates?.get(key) ?? null)
          : normalizedQualityBenchmarkValue(model, key, observed, capability, context),
      evidenceFactor: observed != null ? 1 : (imputedFactors?.get(key) ?? 0),
      observed: observed != null,
      weight,
      index: isAggregateIndex(key)
        ? {
            reportedCount: reportedIndexBenchmarkCount(model, key),
            namedComponents: reportedIndexBenchmarkNames(model, key).map(benchmarkKeyNamed),
          }
        : null,
    });
  }
  return inputs;
}

function qualityScoreParts(inputs: BenchmarkScoreInput[], config: ScoringConfig) {
  const tasks = inputs.filter(({ index }) => index == null);
  const scoredTasks = tasks.filter(({ value }) => value != null);
  const observedIndexes = inputs.flatMap(({ key, value, observed, weight, index }) =>
    index != null && observed && value != null ? [{ key, value, weight, ...index }] : [],
  );
  const breadths = qualityIndexBreadths(
    observedIndexes,
    scoredTasks.filter(({ observed }) => observed).map(({ key }) => key),
  );
  const indexes = observedIndexes.map(({ key, value, weight }) => ({
    key,
    value,
    weight: weight * (breadths.get(key) ?? 0),
  }));
  // The blend uses all selected task weights. Retention counts only the supported part of each weight.
  const taskWeight =
    tasks.reduce((sum, task) => sum + task.weight, 0) * config.directBenchmarkWeightMultiplier;
  const { evidenceSupport, retention } = qualityEvidence(inputs, breadths, config);
  const groupMean = (group: BenchmarkGroup) =>
    weightedMeanOfFinite(
      scoredTasks.filter(({ key }) => config.benchmarkPortfolio[key]?.group === group),
    );
  return {
    evidenceSupport,
    parts: {
      frontier: groupMean("frontier"),
      baseline: groupMean("baseline"),
      taskWeight,
      indexes,
      retention,
    },
  };
}

function qualityEvidence(
  inputs: BenchmarkScoreInput[],
  breadths: ReadonlyMap<string, number>,
  config: ScoringConfig,
) {
  if (!inputs.some(({ value }) => value != null)) return { evidenceSupport: null, retention: 1 };
  let totalWeight = 0;
  let supportedWeight = 0;
  let retentionWeight = 0;
  for (const { key, weight, evidenceFactor, index } of inputs) {
    totalWeight += weight;
    supportedWeight += weight * evidenceFactor;
    const multiplier =
      index != null ? (breadths.get(key) ?? 0) : config.directBenchmarkWeightMultiplier;
    retentionWeight += weight * multiplier * evidenceFactor;
  }
  const minimum = config.qualityCoverageMinimumRetention;
  return {
    evidenceSupport: clamp01(supportedWeight / totalWeight),
    retention:
      minimum +
      (1 - minimum) *
        evidenceRetentionFactor(
          retentionWeight,
          config.qualityRetention.floor,
          config.qualityRetention.full,
        ),
  };
}

/** Variants outside the comparison graph keep their own means. */
function pairwiseGroupMeans(
  variants: readonly PreparedQualityScores[],
  group: BenchmarkGroup,
  config: ScoringConfig,
) {
  const means = variants.map(({ scoreParts }) => scoreParts.intelligence[group]);
  const weight = config.pairwiseIntelligenceWeight;
  if (weight === 0 || config.intelligenceGroupWeights[group] === 0) return means;

  const { scoresByVariant } = fitPairwiseQualityScores(
    variants.map(({ candidate }) => candidate),
    config,
    group,
  );
  const compared = variants.flatMap(({ candidate }, index) => {
    const mean = means[index];
    const percentile = scoresByVariant.get(effortQualityKey(candidate, "intelligence"));
    return mean == null || percentile == null ? [] : [{ candidate, index, mean, percentile }];
  });
  const weights = modelCalibrationWeights(
    compared.map(({ candidate }) => canonicalModelKey(candidate)),
  );
  const meanAt = weightedQuantileFunction(
    compared.map(({ mean }, index) => ({ value: mean, weight: weights[index]! })),
  );
  for (const { index, mean, percentile } of compared) {
    means[index] = (1 - weight) * mean + weight * meanAt(percentile / 100)!;
  }
  return means;
}

/**
 * Only variants with both an index result and a frontier mean set that index's scale; an index with no such peers contributes nothing.
 * An effort that lacks an index its model's other efforts have takes their mean offset from the frontier mean, at their mean weight, without gaining evidence.
 */
function frontierScaledIndexes(
  variants: readonly PreparedQualityScores[],
  capability: BenchmarkCapability,
): WeightedValue[][] {
  const parts = variants.map(({ candidate, scoreParts }) => {
    const { frontier, indexes } = scoreParts[capability];
    return { modelKey: canonicalModelKey(candidate), frontier, indexes };
  });
  const peers = parts.flatMap(({ modelKey, frontier, indexes }) =>
    frontier == null ? [] : indexes.map(({ key, value }) => ({ key, modelKey, value, frontier })),
  );
  const scales = new Map(
    [...groupBy(peers, (peer) => peer.key)].map(([key, results]) => [key, frontierScale(results)]),
  );
  const scaled = parts.map(({ modelKey, frontier, indexes }) => ({
    modelKey,
    frontier,
    indexes: indexes.flatMap(({ key, value, weight }) => {
      const scale = scales.get(key);
      return scale ? [{ key, value: scale(value), weight }] : [];
    }),
  }));

  const offsetsByModel = groupBy(
    scaled.flatMap(({ modelKey, frontier, indexes }) =>
      frontier == null
        ? []
        : indexes.map(({ key, value, weight }) => ({
            key,
            modelKey,
            offset: value - frontier,
            weight,
          })),
    ),
    ({ modelKey }) => modelKey,
  );
  return scaled.map(({ modelKey, frontier, indexes }) => {
    if (frontier == null) return indexes;
    const ownKeys = new Set(indexes.map(({ key }) => key));
    const missing = (offsetsByModel.get(modelKey) ?? []).filter(({ key }) => !ownKeys.has(key));
    const carried = [...groupBy(missing, ({ key }) => key).values()].map((results) => ({
      value: clampScore(frontier + meanOfFinite(results.map(({ offset }) => offset))!),
      weight: meanOfFinite(results.map(({ weight }) => weight))!,
    }));
    return [...indexes, ...carried];
  });
}

/** Read an index's model-balanced percentile off the same variants' frontier means. */
function frontierScale(peers: readonly { modelKey: string; value: number; frontier: number }[]) {
  const weights = modelCalibrationWeights(peers.map(({ modelKey }) => modelKey));
  const standing = weightedQuantileRanker(
    peers.map(({ value }, index) => ({ value, weight: weights[index]! })),
  );
  const frontierAt = weightedQuantileFunction(
    peers.map(({ frontier }, index) => ({ value: frontier, weight: weights[index]! })),
  );
  return (value: number) => frontierAt(standing(value)! / 100)!;
}

function retainedScore(
  { taskWeight, retention }: QualityScoreParts,
  benchmarkMean: number | null,
  indexes: readonly WeightedValue[],
) {
  const mean = weightedMeanOfFinite([{ value: benchmarkMean, weight: taskWeight }, ...indexes]);
  return mean == null ? null : retention * mean;
}
