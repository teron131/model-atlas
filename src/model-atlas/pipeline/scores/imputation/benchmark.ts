/** Benchmark imputation learns and validates contextual predictions from direct evidence while retaining separate evidence-factor and observation maps. */

import {
  type CalibrationObservation,
  calibrationObservations,
  distinctModelCount,
  modelCalibrationWeights,
} from "../../../benchmarks/calibration-population";
import type { BenchmarkCapability } from "../../../benchmarks/factory";
import {
  benchmarkAllocation,
  benchmarkResultPosition,
  benchmarkValue,
  benchmarkValueAtScalePosition,
} from "../../../benchmarks/registry";
import {
  MAX_NORMALIZED_IMPUTATION_ERROR,
  type ScoringConfig,
  selectedBenchmarkKeys,
} from "../../../config/stage";
import { canonicalModelKey, canonicalVariantKey } from "../../../identity/normalization";
import {
  clamp01,
  linearScore,
  type MinMaxRange,
  minMaxRange,
  weightedMeanOfFinite,
  weightedMedianOfFinite,
  weightedQuantileFunction,
  weightedQuantileRanker,
} from "../../../math-utils";
import { groupBy, type JsonObject } from "../../../runtime";
import { normalizedMetricValue, observedRangesByBenchmark } from "../quality-context";

export type BenchmarkImputationByModel = ReadonlyMap<JsonObject, ReadonlyMap<string, number>>;

export type BenchmarkImputationFactorsByModel = ReadonlyMap<
  JsonObject,
  ReadonlyMap<string, number>
>;

type BenchmarkImputationDiagnostic = {
  validationSampleCount: number;
  distinctModelCount: number;
  normalizedMedianAbsoluteError: number | null;
  normalizedBaselineMedianAbsoluteError: number | null;
  imputationAllowed: boolean;
};

type BenchmarkScoringModelIdentity = {
  id?: unknown;
  name?: unknown;
  reasoning_effort?: unknown;
};

type BenchmarkScoringModel = BenchmarkScoringModelIdentity & {
  benchmarks?: unknown;
  intelligence?: unknown;
};

export type BenchmarkScoringPreparation = {
  imputationByModel: BenchmarkImputationByModel;
  imputationFactorsByModel: BenchmarkImputationFactorsByModel;
  imputationByVariant: ReadonlyMap<string, ReadonlyMap<string, number>>;
  imputationFactorsByVariant: ReadonlyMap<string, ReadonlyMap<string, number>>;
};

type MutableImputationMaps = {
  imputationByModel: Map<JsonObject, Map<string, number>>;
  imputationFactorsByModel: Map<JsonObject, Map<string, number>>;
};

type ImputationPreparation = MutableImputationMaps & {
  imputationDiagnosticsByKey: Map<string, BenchmarkImputationDiagnostic>;
};

const MIN_IMPUTATION_EVIDENCE_VALUES = 3;
const MIN_IMPUTATION_REFERENCE_MODELS = 3;
const MIN_IMPUTATION_VALIDATION_MODELS = 4;
const IMPUTATION_CAPABILITIES = ["intelligence", "agentic"] as const;

/** Resolve prepared benchmark values after candidate and public-model projection replace row identity. */
export function benchmarkImputationValues(
  scoringPreparation: BenchmarkScoringPreparation,
  model: BenchmarkScoringModelIdentity,
): ReadonlyMap<string, number> | undefined {
  return (
    scoringPreparation.imputationByModel.get(model as JsonObject) ??
    scoringPreparation.imputationByVariant.get(canonicalVariantKey(model))
  );
}

/** Looked up like `benchmarkImputationValues`. */
export function benchmarkImputationFactors(
  scoringPreparation: BenchmarkScoringPreparation,
  model: BenchmarkScoringModelIdentity,
): ReadonlyMap<string, number> | undefined {
  return (
    scoringPreparation.imputationFactorsByModel.get(model as JsonObject) ??
    scoringPreparation.imputationFactorsByVariant.get(canonicalVariantKey(model))
  );
}

/** Remove generic benchmark estimates for rows whose direct evidence must stand on its own. */
export function withoutBenchmarkImputationForModels(
  scoringPreparation: BenchmarkScoringPreparation,
  models: readonly BenchmarkScoringModelIdentity[],
): BenchmarkScoringPreparation {
  const modelSet = new Set(models as readonly JsonObject[]);
  const variantKeys = new Set(models.map(canonicalVariantKey));
  return {
    ...scoringPreparation,
    imputationByModel: new Map(
      [...scoringPreparation.imputationByModel].filter(([model]) => !modelSet.has(model)),
    ),
    imputationFactorsByModel: new Map(
      [...scoringPreparation.imputationFactorsByModel].filter(([model]) => !modelSet.has(model)),
    ),
    imputationByVariant: new Map(
      [...scoringPreparation.imputationByVariant].filter(([key]) => !variantKeys.has(key)),
    ),
    imputationFactorsByVariant: new Map(
      [...scoringPreparation.imputationFactorsByVariant].filter(([key]) => !variantKeys.has(key)),
    ),
  };
}

/** A direct result counts in full; otherwise the imputed value counts at its evidence factor. Null without a preparation, where only direct results count, and for an imputed value whose factor is not positive. */
export function benchmarkQualityEvidence(
  model: BenchmarkScoringModel,
  key: string,
  scoringPreparation?: BenchmarkScoringPreparation,
): { evidenceFactor: number; value: number } | null {
  const direct = benchmarkValue(model, key);
  if (direct != null) {
    return { evidenceFactor: 1, value: direct };
  }
  if (scoringPreparation == null) {
    return null;
  }
  const value = benchmarkImputationValues(scoringPreparation, model)?.get(key) ?? null;
  const evidenceFactor = benchmarkImputationFactors(scoringPreparation, model)?.get(key) ?? null;
  return value == null || evidenceFactor == null || evidenceFactor <= 0
    ? null
    : { evidenceFactor: clamp01(evidenceFactor), value };
}

type CapabilityBenchmarkContext = readonly { key: string; weight: number }[];

type BenchmarkRanges = ReadonlyMap<string, MinMaxRange | null>;

type ObservedContext = {
  values: { key: string; weight: number; value: number }[];
  support: number;
  fullScore?: number | null;
};

/** Reuse each model's observations for one target. A holdout that moves a normalization bound needs a fresh score on those same inputs. */
function prepareContext(
  context: CapabilityBenchmarkContext,
  targetKey: string,
  fullRanges: BenchmarkRanges,
  minimumEvidenceValues: number,
) {
  const inputs = context.filter(({ key }) => key !== targetKey);
  const possibleWeight = inputs.reduce((sum, { weight }) => sum + weight, 0);
  const rows = new Map<JsonObject, ObservedContext>();
  const observed = (model: JsonObject): ObservedContext => {
    const existing = rows.get(model);
    if (existing) return existing;
    const values = [];
    let observedWeight = 0;
    for (const { key, weight } of inputs) {
      const value = benchmarkValue(model, key);
      if (value == null) continue;
      values.push({ key, weight, value });
      observedWeight += weight;
    }
    const row = { values, support: possibleWeight > 0 ? observedWeight / possibleWeight : 0 };
    rows.set(model, row);
    return row;
  };
  return {
    support: (model: JsonObject) => observed(model).support,
    score(model: JsonObject, ranges: BenchmarkRanges) {
      const row = observed(model);
      if (ranges === fullRanges && row.fullScore !== undefined) return row.fullScore;
      let count = 0;
      let weightedSum = 0;
      let totalWeight = 0;
      for (const { key, weight, value } of row.values) {
        const normalized = normalizedMetricValue(ranges, key, value);
        if (normalized == null || !Number.isFinite(normalized)) continue;
        count++;
        weightedSum += normalized * weight;
        totalWeight += weight;
      }
      const score =
        count >= minimumEvidenceValues && totalWeight > 0 ? weightedSum / totalWeight : null;
      if (ranges === fullRanges) row.fullScore = score;
      return score;
    },
  };
}

/** Keep displayed predictors available in both capabilities independently of their direct scoring participation. */
function capabilityBenchmarkContext(
  capability: BenchmarkCapability,
  scoringConfig: ScoringConfig,
): CapabilityBenchmarkContext {
  const selectedKeys =
    capability === "intelligence"
      ? scoringConfig.intelligenceBenchmarkKeys
      : scoringConfig.agenticBenchmarkKeys;
  const displayKeys =
    capability === "intelligence"
      ? scoringConfig.intelligenceBenchmarkDisplayKeys
      : scoringConfig.agenticBenchmarkDisplayKeys;
  const benchmarkKeys = [...new Set([...displayKeys, ...selectedKeys])];
  return benchmarkKeys.flatMap((key) => {
    const weight = benchmarkAllocation(key, capability, scoringConfig.benchmarkPortfolio);
    return weight > 0 && Number.isFinite(weight) ? [{ key, weight }] : [];
  });
}

function imputationEvidenceFactor(diagnostic: BenchmarkImputationDiagnostic): number {
  const normalizedError = diagnostic.normalizedMedianAbsoluteError;
  if (!diagnostic.imputationAllowed || normalizedError == null) {
    return 0;
  }
  return clamp01(1 - normalizedError / MAX_NORMALIZED_IMPUTATION_ERROR);
}

type ContextualPrediction = {
  contextSupport: number;
  /** A scoring-scale position, as are the target observations it is drawn from. */
  value: number;
};

type TargetDistribution = {
  observations: readonly CalibrationObservation<JsonObject>[];
  quantile: (fraction: number) => number | null;
};

/** Build one capability-specific predictor from observed context and target values only. */
function buildCapabilityPredictor(
  target: TargetDistribution,
  ranges: BenchmarkRanges,
  context: ReturnType<typeof prepareContext>,
): ((model: JsonObject) => ContextualPrediction | null) | null {
  const pairs = [];
  for (const { modelKey, item, value, weight } of target.observations) {
    const score = context.score(item, ranges);
    if (score != null && Number.isFinite(score)) {
      pairs.push({ modelKey, value: score, target: value, weight });
    }
  }
  if (distinctModelCount(pairs) < MIN_IMPUTATION_REFERENCE_MODELS) return null;
  let targetQuantile = target.quantile;
  // Missing context can drop just one effort, so redistribute that model's weight over its remaining pairs.
  if (pairs.length !== target.observations.length) {
    const weights = modelCalibrationWeights(pairs.map((pair) => pair.modelKey));
    for (const [index, pair] of pairs.entries()) pair.weight = weights[index]!;
    targetQuantile = weightedQuantileFunction(
      pairs.map(({ target, weight }) => ({ value: target, weight })),
    );
  }
  const contextRank = weightedQuantileRanker(pairs);
  return (model) => {
    const percentile = contextRank(context.score(model, ranges));
    const value = percentile == null ? null : targetQuantile(percentile / 100);
    return value == null ? null : { contextSupport: context.support(model), value };
  };
}

type WeightedBenchmarkPredictor = {
  predict: ((model: JsonObject) => ContextualPrediction | null) | null;
  weight: number;
};

type WeightedContext = { context: ReturnType<typeof prepareContext>; weight: number };

function fitBenchmark(
  observations: readonly CalibrationObservation<JsonObject>[],
  ranges: BenchmarkRanges,
  contexts: readonly WeightedContext[],
) {
  const target = { observations, quantile: weightedQuantileFunction(observations) };
  const predictors = contexts.map(({ context, weight }) => ({
    predict: buildCapabilityPredictor(target, ranges, context),
    weight,
  }));
  return {
    baseline: target.quantile(0.5),
    predict: (model: JsonObject) => predictedBenchmarkValue(model, predictors),
  };
}

function predictedBenchmarkValue(
  model: JsonObject,
  predictors: readonly WeightedBenchmarkPredictor[],
): ContextualPrediction | null {
  const predictions = predictors.map(({ predict, weight }) => ({
    prediction: predict?.(model) ?? null,
    weight,
  }));
  const value = weightedMeanOfFinite(
    predictions.map(({ prediction, weight }) => ({
      value: prediction?.value ?? null,
      weight,
    })),
  );
  const contextSupport = weightedMeanOfFinite(
    predictions.map(({ prediction, weight }) => ({
      value: prediction?.contextSupport ?? null,
      weight,
    })),
  );
  return value == null || contextSupport == null ? null : { contextSupport, value };
}

/** Validate one benchmark's imputer while withholding every variant of the observed model. */
function imputationDiagnostic(
  models: JsonObject[],
  observations: CalibrationObservation<JsonObject>[],
  targetBenchmarkKey: string,
  contexts: readonly WeightedContext[],
  rangesForHoldout: (modelKey: string) => BenchmarkRanges,
): BenchmarkImputationDiagnostic {
  const normalizedAbsoluteErrorByModel = new Map<JsonObject, number>();
  const baselineErrorByModel = new Map<JsonObject, number>();
  // Holding out a whole model leaves every other model's effort weights intact.
  for (const [modelKey, observed] of groupBy(observations, (row) => row.modelKey)) {
    const ranges = rangesForHoldout(modelKey);
    const { baseline, predict } = fitBenchmark(
      observations.filter((row) => row.modelKey !== modelKey),
      ranges,
      contexts,
    );
    const range = ranges.get(targetBenchmarkKey) ?? null;
    const normalizedBaseline = linearScore(range, baseline);
    for (const { item: model, value } of observed) {
      const prediction = predict(model);
      const normalizedPrediction = linearScore(range, prediction?.value ?? null);
      const normalizedActual = linearScore(range, value);
      if (normalizedPrediction == null || normalizedActual == null) continue;
      normalizedAbsoluteErrorByModel.set(model, Math.abs(normalizedPrediction - normalizedActual));
      if (normalizedBaseline != null)
        baselineErrorByModel.set(model, Math.abs(normalizedBaseline - normalizedActual));
    }
  }
  const validationErrors = calibrationObservations(
    models,
    (model) => normalizedAbsoluteErrorByModel.get(model) ?? null,
  );
  const normalizedMedianAbsoluteError = weightedMedianOfFinite(validationErrors);
  const validationModelCount = distinctModelCount(validationErrors);
  return {
    validationSampleCount: validationErrors.length,
    distinctModelCount: validationModelCount,
    normalizedMedianAbsoluteError,
    normalizedBaselineMedianAbsoluteError: weightedMedianOfFinite(
      calibrationObservations(models, (model) => baselineErrorByModel.get(model) ?? null),
    ),
    imputationAllowed:
      validationModelCount >= MIN_IMPUTATION_VALIDATION_MODELS &&
      normalizedMedianAbsoluteError != null &&
      normalizedMedianAbsoluteError <= MAX_NORMALIZED_IMPUTATION_ERROR,
  };
}

/** Calibrate selected targets from observed peer evidence with model-held-out validation; an explicit query cohort is projected without changing training ranges or validation. */
export function prepareBenchmarkImputation(
  models: JsonObject[],
  scoringConfig: ScoringConfig,
  targetKeys?: readonly string[],
  minimumEvidenceValues = MIN_IMPUTATION_EVIDENCE_VALUES,
  queryModels = models,
): ImputationPreparation {
  const selectedKeys = selectedBenchmarkKeys(scoringConfig);
  const benchmarkKeys = [
    ...new Set([
      ...scoringConfig.intelligenceBenchmarkDisplayKeys,
      ...scoringConfig.agenticBenchmarkDisplayKeys,
      ...selectedKeys,
    ]),
  ];
  const imputationByModel = new Map<JsonObject, Map<string, number>>();
  const imputationFactorsByModel = new Map<JsonObject, Map<string, number>>();
  const diagnosticsByKey = new Map<string, BenchmarkImputationDiagnostic>();
  const capabilityContexts = {
    intelligence: capabilityBenchmarkContext("intelligence", scoringConfig),
    agentic: capabilityBenchmarkContext("agentic", scoringConfig),
  };
  const rangesByKey = observedRangesByBenchmark(models, benchmarkKeys);
  const variantsByModel = groupBy(models, (model) => canonicalModelKey(model));
  const targets = targetKeys ?? selectedKeys;
  // A single-target fit never revisits a holdout, so only multi-target fits retain its ranges.
  const heldOutRanges = targets.length > 1 ? new Map<string, BenchmarkRanges>() : null;
  const rangesForHoldout = (modelKey: string): BenchmarkRanges => {
    const existing = heldOutRanges?.get(modelKey);
    if (existing) return existing;
    const ranges = rangesWithout(rangesByKey, variantsByModel.get(modelKey)!, models);
    heldOutRanges?.set(modelKey, ranges);
    return ranges;
  };
  for (const key of targets) {
    const portfolioEntry = scoringConfig.benchmarkPortfolio[key];
    if (portfolioEntry == null) {
      continue;
    }
    const observations = calibrationObservations(models, (model) =>
      benchmarkResultPosition(model, key),
    );
    const contexts = IMPUTATION_CAPABILITIES.flatMap((capability) => {
      const weight = portfolioEntry.dimensionLoadings[capability];
      if (!(weight > 0)) return [];
      const context = prepareContext(
        capabilityContexts[capability],
        key,
        rangesByKey,
        minimumEvidenceValues,
      );
      return [{ context, weight }];
    });
    const diagnostic = imputationDiagnostic(models, observations, key, contexts, rangesForHoldout);
    diagnosticsByKey.set(key, diagnostic);
    if (!diagnostic.imputationAllowed || queryModels.length === 0) {
      continue;
    }
    const { predict } = fitBenchmark(observations, rangesByKey, contexts);
    for (const model of queryModels) {
      if (benchmarkValue(model, key) != null || imputationByModel.get(model)?.has(key)) {
        continue;
      }
      const prediction = predict(model);
      if (prediction == null || !Number.isFinite(prediction.value)) continue;
      const imputedValuesByKey = imputationByModel.get(model) ?? new Map<string, number>();
      imputedValuesByKey.set(key, benchmarkValueAtScalePosition(key, prediction.value));
      imputationByModel.set(model, imputedValuesByKey);
      const factorsByKey = imputationFactorsByModel.get(model) ?? new Map<string, number>();
      factorsByKey.set(key, imputationEvidenceFactor(diagnostic) * prediction.contextSupport);
      imputationFactorsByModel.set(model, factorsByKey);
    }
  }
  return {
    imputationByModel,
    imputationFactorsByModel,
    imputationDiagnosticsByKey: diagnosticsByKey,
  };
}

/** The observed ranges without the held-out models: a range moves only when a held-out value sits on one of its bounds, so when none does the full ranges come back as the same map. */
function rangesWithout(
  rangesByKey: BenchmarkRanges,
  heldOutModels: readonly JsonObject[],
  models: readonly JsonObject[],
): BenchmarkRanges {
  let trainingModels: JsonObject[] | undefined;
  let trainingRanges: Map<string, MinMaxRange | null> | null = null;
  for (const [key, range] of rangesByKey) {
    if (
      range != null &&
      heldOutModels.some((model) => {
        const position = benchmarkResultPosition(model, key);
        return position === range.min || position === range.max;
      })
    ) {
      if (!trainingModels) {
        const heldOut = new Set(heldOutModels);
        trainingModels = models.filter((model) => !heldOut.has(model));
      }
      trainingRanges ??= new Map(rangesByKey);
      trainingRanges.set(
        key,
        minMaxRange(trainingModels.map((model) => benchmarkResultPosition(model, key))),
      );
    }
  }
  return trainingRanges ?? rangesByKey;
}

/** Imputed values live only in the returned map; the models' own benchmark fields stay unfilled. */
export function buildBenchmarkImputationByModel(
  models: JsonObject[],
  scoringConfig: ScoringConfig,
): Map<JsonObject, Map<string, number>> {
  return prepareBenchmarkImputation(models, scoringConfig).imputationByModel;
}

/** Report leave-one-model-out reliability evidence for every selected benchmark imputer. */
export function buildBenchmarkImputationDiagnosticsByKey(
  models: JsonObject[],
  scoringConfig: ScoringConfig,
): Map<string, BenchmarkImputationDiagnostic> {
  return prepareBenchmarkImputation(models, scoringConfig).imputationDiagnosticsByKey;
}

export function prepareBenchmarkScoring(
  models: JsonObject[],
  scoringConfig: ScoringConfig,
): BenchmarkScoringPreparation {
  const { imputationByModel, imputationFactorsByModel } = prepareBenchmarkImputation(
    models,
    scoringConfig,
  );
  const imputationByVariant = new Map<string, ReadonlyMap<string, number>>();
  const imputationFactorsByVariant = new Map<string, ReadonlyMap<string, number>>();
  for (const model of models) {
    const key = canonicalVariantKey(model);
    const values = imputationByModel.get(model);
    const factorsByKey = imputationFactorsByModel.get(model);
    if (values != null) {
      imputationByVariant.set(key, values);
    }
    if (factorsByKey != null) {
      imputationFactorsByVariant.set(key, factorsByKey);
    }
  }
  return {
    imputationByModel,
    imputationFactorsByModel,
    imputationByVariant,
    imputationFactorsByVariant,
  };
}
