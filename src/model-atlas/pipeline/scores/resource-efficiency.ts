/** Resource efficiency compares a model's log resource use with what other models of similar quality use, and maps that residual to a 0-100 score or a bounded multiplier. */

import { calibrationObservations } from "../../benchmarks/calibration-population";
import { canonicalModelKey } from "../../identity/normalization";
import {
  clamp,
  gaussianWeight,
  meanOfFinite,
  smoothstep,
  weightedPercentileRanker,
  weightedQuantile,
  weightedQuantileFunction,
  type WeightedValue,
  winsorizedMinMaxScorer,
} from "../../math-utils";

const RESOURCE_QUALITY_SIGMA = 0.5;
const MIN_QUALITY_RANGE_SHARE = 0.35;
const RESOURCE_TAIL_SHARE = 0.025;
const FULL_RESOURCE_SUPPORT = 3;
/** The score that claims neither efficiency nor waste; weak evidence moves a resource score toward it, never toward 0, which would read as the slowest or costliest. */
const NEUTRAL_RESOURCE_SCORE = 50;

type QualityResourcePoint = {
  modelKey: string;
  quality: number | null;
  resource: number | null;
  weight: number;
};

type LocalResiduals = {
  residuals: Array<number | null>;
  peerSupport: number[];
};

type LocalResidual = {
  residual: number;
  peerSupport: number;
};

type ResidualPeers = {
  peers: (QualityResourcePoint & { quality: number; resource: number; coordinate: number })[];
  coordinateOf: (quality: number) => number;
};

type ResourceScoreScale = {
  hasMeaningfulSpread: boolean;
  minMaxScore: (residual: number | null) => number | null;
  percentileScore: (residual: number | null) => number | null;
};

/** Blend a stable local trend with the peer mean as peer support grows, evaluating the trend only within observed peer bounds. */
export function qualityLocalResiduals(
  points: readonly QualityResourcePoint[],
  bandwidth: number,
  minimumDeviation: number,
  fullSupport: number,
): LocalResiduals {
  return localResiduals(points, residualPeers(points, minimumDeviation), bandwidth, fullSupport);
}

/** Apply model-balanced favorable-tail anchors to a completed signal. */
export function modelBalancedMinMaxScores<T extends { id?: unknown; name?: unknown }>(
  models: readonly T[],
  scores: readonly (number | null)[],
  direction: "higher" | "lower",
  calibrationMask?: readonly boolean[],
): Array<number | null> {
  return scores.map(
    winsorizedMinMaxScorer(
      observationsFromValues(models, scores, calibrationMask),
      direction,
      RESOURCE_TAIL_SHARE,
    ),
  );
}

/** Score resource magnitude after removing the model-balanced local expectation at comparable quality. */
export function qualityLocalResourceScores<T extends { id?: unknown; name?: unknown }>(
  models: readonly T[],
  qualityCoordinates: readonly (number | null)[],
  resourceSignals: readonly (number | null)[],
  calibrationMask?: readonly boolean[],
): Array<number | null> {
  const { points, minimumDeviation } = comparisonPopulation(
    models,
    qualityCoordinates,
    resourceSignals,
    calibrationMask,
  );
  const comparisons = qualityLocalResiduals(
    points,
    RESOURCE_QUALITY_SIGMA,
    minimumDeviation,
    FULL_RESOURCE_SUPPORT,
  );
  const scale = resourceScoreScale(models, comparisons, calibrationMask);
  return comparisons.residuals.map((residual, index) =>
    resourceScore(residual, comparisons.peerSupport[index] ?? 0, scale),
  );
}

/**
 * Score one model at any resource signal against the population without it, preparing that population once.
 * The held-out model is neither a peer nor a calibration value, so its signal cannot move any other model's residual or the score scale; each score equals `qualityLocalResourceScores` at that model with only that model masked out.
 */
export function heldOutResourceScorer<T extends { id?: unknown; name?: unknown }>(
  models: readonly T[],
  qualityCoordinates: readonly (number | null)[],
  resourceSignals: readonly (number | null)[],
  heldOutIndex: number,
): (resourceSignal: number) => number | null {
  const calibrationMask = models.map((_, index) => index !== heldOutIndex);
  const { points, minimumDeviation } = comparisonPopulation(
    models,
    qualityCoordinates,
    resourceSignals,
    calibrationMask,
  );
  const peers = residualPeers(points, minimumDeviation);
  const heldOut = points[heldOutIndex];
  if (peers == null || heldOut?.quality == null) {
    return () => null;
  }
  const { modelKey, quality } = heldOut;
  const scale = resourceScoreScale(
    models,
    localResiduals(points, peers, RESOURCE_QUALITY_SIGMA, FULL_RESOURCE_SUPPORT),
    calibrationMask,
  );
  return (resourceSignal) => {
    const { residual, peerSupport } = localResidual(
      modelKey,
      quality,
      resourceSignal,
      peers,
      RESOURCE_QUALITY_SIGMA,
      FULL_RESOURCE_SUPPORT,
    );
    return resourceScore(residual, peerSupport, scale);
  };
}

/** Bound a quality-conditioned log-resource residual around one, retaining the original resource MAD scale rather than rescaling residuals. */
export function qualityAdjustedResourceMultipliers<T extends { id?: unknown; name?: unknown }>(
  models: readonly T[],
  qualityCoordinates: readonly (number | null)[],
  logResources: readonly (number | null)[],
  cap: number,
  calibrationMask?: readonly boolean[],
): number[] {
  const observations = observationsFromValues(
    models,
    logResources.map((value, index) => (qualityCoordinates[index] == null ? null : value)),
    calibrationMask,
  );
  const { points, minimumDeviation } = comparisonPopulation(
    models,
    qualityCoordinates,
    logResources,
    calibrationMask,
  );
  return boundedResidualMultipliers(
    qualityLocalResiduals(points, RESOURCE_QUALITY_SIGMA, minimumDeviation, FULL_RESOURCE_SUPPORT),
    observations,
    cap,
  );
}

function observationsFromValues<T extends { id?: unknown; name?: unknown }>(
  models: readonly T[],
  values: readonly (number | null)[],
  calibrationMask?: readonly boolean[],
) {
  const valueByModel = new Map(
    models.map((model, index) => [
      model,
      calibrationMask?.[index] === false ? null : (values[index] ?? null),
    ]),
  );
  return calibrationObservations(models, (model) => valueByModel.get(model) ?? null);
}

/** A masked or incomplete model weighs zero, so it can be scored but never serves as a peer. */
function comparisonPopulation<T extends { id?: unknown; name?: unknown }>(
  models: readonly T[],
  qualityCoordinates: readonly (number | null)[],
  resourceSignals: readonly (number | null)[],
  calibrationMask?: readonly boolean[],
): { points: QualityResourcePoint[]; minimumDeviation: number } {
  const observations = observationsFromValues(
    models,
    qualityCoordinates.map((value, index) => (resourceSignals[index] == null ? null : value)),
    calibrationMask,
  );
  const weights = new Map(observations.map(({ item, weight }) => [item, weight]));
  const qualityValues = observations.map(({ value }) => value);
  const qualityRange =
    qualityValues.length > 0 ? Math.max(...qualityValues) - Math.min(...qualityValues) : 0;
  const points = models.map((model, index) => ({
    modelKey: canonicalModelKey(model),
    quality: qualityCoordinates[index] ?? null,
    resource: resourceSignals[index] ?? null,
    weight: weights.get(model) ?? 0,
  }));
  return { points, minimumDeviation: MIN_QUALITY_RANGE_SHARE * qualityRange };
}

/** Robust quality coordinates and the weighted peers measured in them; `null` when no point can anchor the coordinates. */
function residualPeers(
  points: readonly QualityResourcePoint[],
  minimumDeviation: number,
): ResidualPeers | null {
  const references = points.filter(
    (point): point is QualityResourcePoint & { quality: number; resource: number } =>
      point.quality != null && point.resource != null && point.weight > 0,
  );
  const observations = references.map((point) => ({ value: point.quality, weight: point.weight }));
  const quantile = weightedQuantileFunction(observations);
  const median = quantile(0.5);
  const q25 = quantile(0.25);
  const q75 = quantile(0.75);
  if (median == null || q25 == null || q75 == null) return null;
  // A normal distribution's interquartile range spans 1.349 standard deviations.
  const deviation = Math.max((q75 - q25) / 1.349, minimumDeviation);
  const coordinateOf = (quality: number) =>
    deviation > 0 ? (quality - median) / deviation : quality === median ? 0 : Infinity;
  return {
    peers: references.map((point) => ({ ...point, coordinate: coordinateOf(point.quality) })),
    coordinateOf,
  };
}

function localResiduals(
  points: readonly QualityResourcePoint[],
  peers: ResidualPeers | null,
  bandwidth: number,
  fullSupport: number,
): LocalResiduals {
  const comparisons = points.map((point) =>
    peers == null || point.quality == null || point.resource == null
      ? null
      : localResidual(point.modelKey, point.quality, point.resource, peers, bandwidth, fullSupport),
  );
  return {
    residuals: comparisons.map((comparison) => comparison?.residual ?? null),
    peerSupport: comparisons.map((comparison) => comparison?.peerSupport ?? 0),
  };
}

/** Compare one point with peers from other models only, so a model's own variants never set its expectation. */
function localResidual(
  modelKey: string,
  quality: number,
  resource: number,
  { peers, coordinateOf }: ResidualPeers,
  bandwidth: number,
  fullSupport: number,
): LocalResidual {
  const coordinate = coordinateOf(quality);
  let totalWeight = 0;
  let resourceTotal = 0;
  let distanceTotal = 0;
  let distanceSquares = 0;
  let distanceResourceTotal = 0;
  let minimumCoordinate = Infinity;
  let maximumCoordinate = -Infinity;
  let minimumResource = Infinity;
  let maximumResource = -Infinity;
  for (const peer of peers) {
    if (peer.modelKey === modelKey) continue;
    const weight = peer.weight * gaussianWeight(coordinate, peer.coordinate, bandwidth);
    if (!(weight > 0)) continue;
    const distance = peer.coordinate - coordinate;
    distanceTotal += weight * distance;
    distanceSquares += weight * distance * distance;
    distanceResourceTotal += weight * distance * peer.resource;
    minimumCoordinate = Math.min(minimumCoordinate, peer.coordinate);
    maximumCoordinate = Math.max(maximumCoordinate, peer.coordinate);
    minimumResource = Math.min(minimumResource, peer.resource);
    maximumResource = Math.max(maximumResource, peer.resource);
    totalWeight += weight;
    resourceTotal += weight * peer.resource;
  }
  if (totalWeight <= 0) return { residual: 0, peerSupport: 0 };
  let expectedSignal = resourceTotal / totalWeight;
  // Each base model carries at most one unit of peer weight, so the total counts the models that support the comparison.
  const peerSupport = smoothstep((totalWeight - 1) / (fullSupport - 1));
  const determinant = totalWeight * distanceSquares - distanceTotal ** 2;
  const stableSlope = determinant > Number.EPSILON * totalWeight * distanceSquares * 32;
  if (stableSlope && peerSupport > 0) {
    const intercept =
      (distanceSquares * resourceTotal - distanceTotal * distanceResourceTotal) / determinant;
    const slope =
      (totalWeight * distanceResourceTotal - distanceTotal * resourceTotal) / determinant;
    const offset = clamp(coordinate, minimumCoordinate, maximumCoordinate) - coordinate;
    const fittedSignal = clamp(intercept + slope * offset, minimumResource, maximumResource);
    expectedSignal += peerSupport * (fittedSignal - expectedSignal);
  }
  const residual = resource - expectedSignal;
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(resource), Math.abs(expectedSignal)) * 32;
  return { residual: Math.abs(residual) <= tolerance ? 0 : residual, peerSupport };
}

/** Calibrate score anchors on supported residuals of unmasked models only. */
function resourceScoreScale<T extends { id?: unknown; name?: unknown }>(
  models: readonly T[],
  { residuals, peerSupport }: LocalResiduals,
  calibrationMask?: readonly boolean[],
): ResourceScoreScale {
  const supportedResiduals = residuals.map((residual, index) =>
    (peerSupport[index] ?? 0) > 0 ? residual : null,
  );
  const finiteSupportedResiduals = supportedResiduals.filter(
    (residual, index): residual is number =>
      calibrationMask?.[index] !== false && residual != null && Number.isFinite(residual),
  );
  const residualRange =
    finiteSupportedResiduals.length > 1
      ? Math.max(...finiteSupportedResiduals) - Math.min(...finiteSupportedResiduals)
      : 0;
  const residualScale = Math.max(1, ...finiteSupportedResiduals.map(Math.abs));
  const observations = observationsFromValues(models, supportedResiduals, calibrationMask);
  const minMaxScore = winsorizedMinMaxScorer(observations, "lower", RESOURCE_TAIL_SHARE);
  const percentileRank = weightedPercentileRanker(
    observations.map(({ value, weight }) => ({ value: -value, weight })),
  );
  return {
    hasMeaningfulSpread: residualRange > Number.EPSILON * residualScale * 32,
    minMaxScore,
    percentileScore: (residual) => (residual == null ? null : percentileRank(-residual)),
  };
}

function resourceScore(
  residual: number | null,
  peerSupport: number,
  scale: ResourceScoreScale,
): number | null {
  if (residual == null) {
    return null;
  }
  if (!scale.hasMeaningfulSpread) {
    return NEUTRAL_RESOURCE_SCORE;
  }
  const supportedResidual = peerSupport > 0 ? residual : null;
  const hybridScore = meanOfFinite([
    scale.minMaxScore(supportedResidual),
    scale.percentileScore(supportedResidual),
  ]);
  return towardNeutral(hybridScore ?? NEUTRAL_RESOURCE_SCORE, peerSupport);
}

/** Keep `support` (0–1) of a score's distance from neutral 50: full support leaves the score unchanged, none returns 50. */
export function towardNeutral(score: number, support: number): number {
  return NEUTRAL_RESOURCE_SCORE + support * (score - NEUTRAL_RESOURCE_SCORE);
}

/** Map residuals to a neutral-one multiplier using the original weighted resource MAD and comparison support. */
function boundedResidualMultipliers(
  comparisons: LocalResiduals,
  referenceValues: readonly WeightedValue[],
  cap: number,
): number[] {
  const median = weightedQuantile(referenceValues, 0.5);
  const mad =
    median == null
      ? null
      : weightedQuantile(
          referenceValues.map(({ value, weight }) => ({
            value: value == null ? null : Math.abs(value - median),
            weight,
          })),
          0.5,
        );
  if (cap === 0 || mad == null || mad <= 0) return comparisons.residuals.map(() => 1);
  // 1.4826 turns the MAD into a standard-deviation estimate for normally distributed values.
  const scale = 1.4826 * mad;
  return comparisons.residuals.map((residual, index) =>
    residual == null
      ? 1
      : 1 - cap * comparisons.peerSupport[index]! * clamp(residual / scale / 2, -1, 1),
  );
}
