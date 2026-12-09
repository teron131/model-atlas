/** Final scoring adds Speed and Value to the quality scores from provider telemetry and quality-adjusted task resources, combined at fixed bucket shares and pulled toward neutral 50 where coverage is thin, with each score's evidence share as its evidence support. */

import { benchmarkValue } from "../../benchmarks/registry";
import { RESOURCE_SCORE_BUCKET_WEIGHTS, type ScoringConfig } from "../../config/stage";
import { canonicalModelKey, reasoningEffortRank } from "../../identity/normalization";
import {
  logInputMinMaxScores,
  meanOfFinite,
  nonnegativeFiniteNumber,
  positiveFiniteNumber,
  weightedMeanOfFinite,
} from "../../math-utils";
import type { ModelAtlasCandidate, ModelAtlasScoredCandidate } from "../model-types";
import { logBlendedPrice } from "./blended-price";
import {
  benchmarkQualityEvidence,
  type BenchmarkScoringPreparation,
  directTaskResource,
  type EffortResourceImputation,
  imputedTaskResource,
  type TaskResourceKind,
} from "./imputation";
import { coverageMultiplier } from "./normalization";
import {
  modelBalancedMinMaxScores,
  qualityLocalResourceScores,
  towardNeutral,
} from "./resource-efficiency";
import { separatedBenchmarkResourceEvidence } from "./resource-metrics";

type WeightedSignal = {
  value: number | null;
  weight: number;
};

type WeightedResourceEfficiencyEvidence = {
  benchmarkKeys: readonly string[];
  signalsByModel: WeightedSignal[][];
};

type ResourceScoreResult = {
  scores: Array<number | null>;
  evidenceShares: Array<number | null>;
};

type ResourceScoreInputs = {
  providerSpeedScores: readonly (readonly (number | null)[])[];
  priceComponentScores: readonly (readonly (number | null)[])[];
  taskTimeComponentEvidence: WeightedResourceEfficiencyEvidence;
  taskCostComponentEvidence: WeightedResourceEfficiencyEvidence;
};

type ResourceScoringModel = ModelAtlasCandidate | ModelAtlasScoredCandidate;

function finiteSignalWeight(signals: WeightedSignal[]): number {
  return signals.reduce(
    (total, signal) =>
      signal.value != null &&
      Number.isFinite(signal.value) &&
      Number.isFinite(signal.weight) &&
      signal.weight > 0
        ? total + signal.weight
        : total,
    0,
  );
}

function perComponentWeight(bucketWeight: number, componentCount: number): number {
  return componentCount > 0 ? bucketWeight / componentCount : 0;
}

function blendedPrice(model: ResourceScoringModel): number | null {
  return nonnegativeFiniteNumber(model.cost?.blended_price);
}

function taskResourceEfficiencyEvidence(
  models: ResourceScoringModel[],
  scoringConfig: ScoringConfig,
  kind: TaskResourceKind,
  scoringPreparation?: BenchmarkScoringPreparation,
  resourceImputation?: EffortResourceImputation,
): WeightedResourceEfficiencyEvidence {
  const signalsByModel = models.map(() => [] as WeightedSignal[]);
  const benchmarkKeys: string[] = [];
  for (const [key, entry] of Object.entries(scoringConfig.benchmarkPortfolio).sort(
    ([left], [right]) => left.localeCompare(right),
  )) {
    if (entry.resourcePolicy == null) {
      continue;
    }
    const separated = models.map((model) => separatedBenchmarkResourceEvidence(model, key, kind));
    if (separated.some((sources) => sources != null && sources.length > 0)) {
      benchmarkKeys.push(key);
      const sources = new Set(
        separated.flatMap((items) => items?.map((item) => item.source) ?? []),
      );
      for (const source of sources) {
        const sourceEvidence = separated.map(
          (sources) => sources?.find((item) => item.source === source) ?? null,
        );
        if (!sourceEvidence.some((item) => item != null)) continue;
        const scores = qualityLocalResourceScores(
          models,
          sourceEvidence.map((item) => item?.quality ?? null),
          sourceEvidence.map((item) => (item == null ? null : Math.log(item.amount))),
          sourceEvidence.map((item) => item != null),
        );
        for (const [modelIndex, score] of scores.entries()) {
          signalsByModel[modelIndex]?.push({
            value: score,
            weight: score == null ? 0 : (sourceEvidence[modelIndex]?.allocation ?? 0),
          });
        }
      }
      continue;
    }
    const evidence = models.map((model) => {
      const quality = benchmarkQualityEvidence(model, key, scoringPreparation);
      if (quality == null) {
        return null;
      }
      const directAmount = directTaskResource(model, key, scoringConfig, kind);
      if (directAmount != null) {
        return {
          calibration: benchmarkValue(model, key) != null,
          quality: quality.value,
          resource: Math.log(directAmount),
          weight: quality.evidenceFactor,
        };
      }
      const estimate =
        resourceImputation == null
          ? null
          : imputedTaskResource(resourceImputation, model, key, kind);
      return estimate == null
        ? null
        : {
            calibration: false,
            quality: quality.value,
            resource: Math.log(estimate.amount),
            weight: quality.evidenceFactor * estimate.evidenceFactor,
          };
    });
    if (!evidence.some((item) => item != null)) {
      continue;
    }
    benchmarkKeys.push(key);
    const scores = qualityLocalResourceScores(
      models,
      evidence.map((item) => item?.quality ?? null),
      evidence.map((item) => item?.resource ?? null),
      evidence.map((item) => item?.calibration === true),
    );
    for (const [modelIndex, score] of scores.entries()) {
      signalsByModel[modelIndex]?.push({
        value: score,
        weight: score == null ? 0 : (evidence[modelIndex]?.weight ?? 0),
      });
    }
  }
  return { benchmarkKeys, signalsByModel };
}

function evidenceShare(
  signals: WeightedSignal[],
  totalWeight: number,
  score: number | null,
): number | null {
  return score == null ? null : Math.min(1, finiteSignalWeight(signals) / totalWeight);
}

/** Every effort of a base model takes the coverage of its source-default variant, which carries the model-level results; a population without that variant falls back to its highest-effort variant. */
function defaultVariantCoverageMultipliers(
  models: readonly ResourceScoringModel[],
  signalsByModel: readonly WeightedSignal[][],
  totalWeight: number,
): number[] {
  const indexesByModel = new Map<string, number[]>();
  for (const [index, model] of models.entries()) {
    const modelKey = canonicalModelKey(model);
    indexesByModel.set(modelKey, [...(indexesByModel.get(modelKey) ?? []), index]);
  }
  const multipliers = models.map(() => 0);
  for (const indexes of indexesByModel.values()) {
    const defaultIndex =
      indexes.find((index) => models[index]?.source_default) ??
      indexes.reduce((selectedIndex, index) =>
        reasoningEffortRank(models[index]?.reasoning_effort) >
        reasoningEffortRank(models[selectedIndex]?.reasoning_effort)
          ? index
          : selectedIndex,
      );
    const multiplier = coverageMultiplier(
      finiteSignalWeight(signalsByModel[defaultIndex] ?? []),
      totalWeight,
    );
    for (const index of indexes) {
      multipliers[index] = multiplier;
    }
  }
  return multipliers;
}

function resourceScores(
  models: readonly ResourceScoringModel[],
  nonBenchmarkScores: readonly (readonly (number | null)[])[],
  benchmarkEvidence: WeightedResourceEfficiencyEvidence,
): ResourceScoreResult {
  const nonBenchmarkComponentWeight = perComponentWeight(
    RESOURCE_SCORE_BUCKET_WEIGHTS.nonBenchmark,
    nonBenchmarkScores.length,
  );
  const benchmarkComponentWeight = perComponentWeight(
    RESOURCE_SCORE_BUCKET_WEIGHTS.benchmark,
    benchmarkEvidence.benchmarkKeys.length,
  );
  const bucketsByModel = models.map((_, index) => ({
    nonBenchmark: nonBenchmarkScores.map((scores) => ({
      value: scores[index] ?? null,
      weight: nonBenchmarkComponentWeight,
    })),
    benchmark: (benchmarkEvidence.signalsByModel[index] ?? []).map((signal) => ({
      ...signal,
      weight: signal.weight * benchmarkComponentWeight,
    })),
  }));
  const signalsByModel = bucketsByModel.map(({ nonBenchmark, benchmark }) => [
    ...nonBenchmark,
    ...benchmark,
  ]);
  const totalWeight =
    nonBenchmarkComponentWeight * nonBenchmarkScores.length +
    benchmarkComponentWeight * benchmarkEvidence.benchmarkKeys.length;
  // Each bucket keeps its share however many of its inputs a variant has: one weighted mean over every input would hand the benchmark share of unmeasured benchmarks to provider speed or price, which then decide a thinly measured variant's score.
  const estimates = bucketsByModel.map(({ nonBenchmark, benchmark }) =>
    weightedMeanOfFinite([
      { value: weightedMeanOfFinite(benchmark), weight: RESOURCE_SCORE_BUCKET_WEIGHTS.benchmark },
      {
        value: weightedMeanOfFinite(nonBenchmark),
        weight: RESOURCE_SCORE_BUCKET_WEIGHTS.nonBenchmark,
      },
    ]),
  );
  const coverageMultipliers = defaultVariantCoverageMultipliers(
    models,
    signalsByModel,
    totalWeight,
  );
  const scores = estimates.map((estimate, index) =>
    estimate == null ? null : towardNeutral(estimate, coverageMultipliers[index] ?? 0),
  );
  const evidenceShares = signalsByModel.map((signals, index) =>
    evidenceShare(signals, totalWeight, scores[index] ?? null),
  );
  return {
    scores,
    evidenceShares,
  };
}

function buildResourceScoreInputs(
  models: ResourceScoringModel[],
  qualityCoordinates: readonly (number | null)[],
  scoringConfig: ScoringConfig,
  scoringPreparation?: BenchmarkScoringPreparation,
  resourceImputation?: EffortResourceImputation,
): ResourceScoreInputs {
  const logBlendedPriceSignals = models.map((model) => logBlendedPrice(blendedPrice(model)));
  const logBlendedPriceScores = modelBalancedMinMaxScores(models, logBlendedPriceSignals, "lower");
  const qualityAdjustedBlendedPriceScores = qualityLocalResourceScores(
    models,
    qualityCoordinates,
    logBlendedPriceSignals,
  );
  const priceComponentScores = [logBlendedPriceScores, qualityAdjustedBlendedPriceScores] as const;
  const throughputSpeedSignals = models.map((model) =>
    positiveFiniteNumber(model.speed?.throughput_tokens_per_second_median),
  );
  const latencySecondsSignals = models.map((model) =>
    positiveFiniteNumber(model.speed?.latency_seconds_median),
  );
  const e2eSecondsSignals = models.map((model) =>
    positiveFiniteNumber(model.speed?.e2e_latency_seconds_median),
  );
  const throughputSpeedScores = logInputMinMaxScores(throughputSpeedSignals, "higher");
  const latencySpeedScores = logInputMinMaxScores(latencySecondsSignals, "lower");
  const e2eSpeedScores = logInputMinMaxScores(e2eSecondsSignals, "lower");
  const providerSpeedScores = [throughputSpeedScores, latencySpeedScores, e2eSpeedScores] as const;
  const taskTimeComponentEvidence = taskResourceEfficiencyEvidence(
    models,
    scoringConfig,
    "time",
    scoringPreparation,
    resourceImputation,
  );
  const taskCostComponentEvidence = taskResourceEfficiencyEvidence(
    models,
    scoringConfig,
    "cost",
    scoringPreparation,
    resourceImputation,
  );
  return {
    providerSpeedScores,
    priceComponentScores,
    taskTimeComponentEvidence,
    taskCostComponentEvidence,
  };
}

export function attachFinalScores(
  models: ModelAtlasCandidate[],
  scoringConfig: ScoringConfig,
  scoringPreparation?: BenchmarkScoringPreparation,
  resourceImputation?: EffortResourceImputation,
): ModelAtlasScoredCandidate[] {
  const intelligenceScores = models.map(
    (model) => model.component_scores?.intelligence_score ?? null,
  );
  const agenticScores = models.map((model) => model.component_scores?.agentic_score ?? null);
  const qualityCoordinates = models.map((_, index) =>
    meanOfFinite([intelligenceScores[index] ?? null, agenticScores[index] ?? null]),
  );
  const inputs = buildResourceScoreInputs(
    models,
    qualityCoordinates,
    scoringConfig,
    scoringPreparation,
    resourceImputation,
  );
  const speed = resourceScores(
    models,
    inputs.providerSpeedScores,
    inputs.taskTimeComponentEvidence,
  );
  const value = resourceScores(
    models,
    inputs.priceComponentScores,
    inputs.taskCostComponentEvidence,
  );
  return models.map((model, index) => {
    const intelligenceScore = intelligenceScores[index] ?? null;
    const agenticScore = agenticScores[index] ?? null;
    const speedScore = speed.scores[index] ?? null;
    const valueScore = value.scores[index] ?? null;
    return {
      ...model,
      scores: {
        intelligence_score: intelligenceScore,
        agentic_score: agenticScore,
        speed_score: speedScore,
        value_score: valueScore,
      },
      confidence: {
        ...model.confidence,
        speed: speed.evidenceShares[index] ?? null,
        value: value.evidenceShares[index] ?? null,
      },
    };
  });
}
