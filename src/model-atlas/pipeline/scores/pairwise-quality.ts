/** Fit normalized differences on shared benchmarks with a model-balanced, matrix-free graph Laplacian, for the comparison that only Intelligence blends into its score. */

import {
  distinctModelCount,
  modelCalibrationWeights,
} from "../../benchmarks/calibration-population";
import type { BenchmarkGroup } from "../../benchmarks/factory";
import { isAggregateIndex } from "../../benchmarks/index-policy";
import {
  benchmarkAllocation,
  type BenchmarkMetricModel,
  benchmarkResultPosition,
} from "../../benchmarks/registry";
import { countsTowardIntelligence, type ScoringConfig } from "../../config/stage";
import { canonicalModelKey } from "../../identity/normalization";
import { linearScore, type MinMaxRange, weightedQuantileRanker } from "../../math-utils";
import { effortQualityKey, observedRangesByBenchmark } from "./quality-context";

type PairwiseQualityModel = BenchmarkMetricModel & {
  id?: unknown;
  name?: unknown;
  reasoning_effort?: unknown;
};

type PairwiseObservation = {
  modelIndex: number;
  modelKey: string;
  score: number;
  referenceWeight: number;
};

type PairwiseEdge = {
  left: number;
  right: number;
  difference: number;
  weight: number;
};

type PairwiseQualityResult = {
  scoresByVariant: ReadonlyMap<string, number>;
  ratingsByVariant: ReadonlyMap<string, number>;
  modelCount: number;
  benchmarkCount: number;
  comparisonCount: number;
};

/**
 * Fit observed cross-model benchmark differences for the largest connected component of exact variants.
 * Aggregate indexes and estimated observations are excluded; benchmark ranges come only from observed values.
 * Returns latent ratings and 0–100 percentile scores, with variants outside the component omitted.
 */
export function fitPairwiseQualityScores(
  models: readonly PairwiseQualityModel[],
  scoringConfig: ScoringConfig,
  group?: BenchmarkGroup,
): PairwiseQualityResult {
  const keys = scoringConfig.intelligenceBenchmarkKeys.filter(
    (key) =>
      !isAggregateIndex(key) &&
      countsTowardIntelligence(key, scoringConfig) &&
      (group == null || scoringConfig.benchmarkPortfolio[key]?.group === group),
  );

  const ranges = observedRangesByBenchmark(models, keys);
  const edges: PairwiseEdge[] = [];
  let benchmarkCount = 0;
  for (const key of keys) {
    const benchmarkWeight = benchmarkAllocation(
      key,
      "intelligence",
      scoringConfig.benchmarkPortfolio,
    );
    if (!(benchmarkWeight > 0)) continue;
    const observations = pairwiseObservationsForKey(models, key, ranges.get(key) ?? null);
    const baseModelCount = distinctModelCount(observations);
    if (baseModelCount < 2) continue;
    benchmarkCount += 1;
    for (let leftIndex = 0; leftIndex < observations.length; leftIndex++) {
      const left = observations[leftIndex]!;
      for (let rightIndex = leftIndex + 1; rightIndex < observations.length; rightIndex++) {
        const right = observations[rightIndex]!;
        if (left.modelKey === right.modelKey) continue;
        edges.push({
          left: left.modelIndex,
          right: right.modelIndex,
          difference: left.score - right.score,
          weight:
            (benchmarkWeight * left.referenceWeight * right.referenceWeight) / (baseModelCount - 1),
        });
      }
    }
  }

  const component = largestConnectedComponent(models.length, edges);
  const componentEdges = edges.filter(
    (edge) => component.has(edge.left) && component.has(edge.right),
  );
  const ratings = fitGraphRatings(models.length, componentEdges);
  const members = [...component];
  const weights = modelCalibrationWeights(
    members.map((index) => canonicalModelKey(models[index]!)),
  );
  const ratingDistribution = members.map((modelIndex, position) => ({
    value: ratings[modelIndex]!,
    weight: weights[position]!,
  }));
  const ratingRank = weightedQuantileRanker(ratingDistribution);
  const scoresByVariant = new Map<string, number>();
  const ratingsByVariant = new Map<string, number>();
  for (const modelIndex of component) {
    const key = effortQualityKey(models[modelIndex]!, "intelligence");
    ratingsByVariant.set(key, ratings[modelIndex]!);
    const score = ratingRank(ratings[modelIndex]!);
    if (score != null) {
      scoresByVariant.set(key, score);
    }
  }
  return {
    scoresByVariant,
    ratingsByVariant,
    modelCount: component.size,
    benchmarkCount,
    comparisonCount: componentEdges.length,
  };
}

/** Preserve proportional observed score gaps; each base model shares one unit of reference mass across its measured efforts. */
function pairwiseObservationsForKey(
  models: readonly PairwiseQualityModel[],
  key: string,
  range: MinMaxRange | null,
): PairwiseObservation[] {
  const values = models.flatMap((model, modelIndex) => {
    const position = benchmarkResultPosition(model, key);
    return position == null || !Number.isFinite(position)
      ? []
      : [{ modelIndex, modelKey: canonicalModelKey(model), position }];
  });
  const weights = modelCalibrationWeights(values.map(({ modelKey }) => modelKey));
  return values.flatMap(({ modelIndex, modelKey, position }, index) => {
    const score = linearScore(range, position);
    return score == null ? [] : [{ modelIndex, modelKey, score, referenceWeight: weights[index]! }];
  });
}

function largestConnectedComponent(
  modelCount: number,
  edges: readonly PairwiseEdge[],
): Set<number> {
  const neighbors = Array.from({ length: modelCount }, () => [] as number[]);
  for (const edge of edges) {
    neighbors[edge.left]!.push(edge.right);
    neighbors[edge.right]!.push(edge.left);
  }
  let largest = new Set<number>();
  const visited = new Set<number>();
  for (let start = 0; start < modelCount; start++) {
    if (visited.has(start) || neighbors[start]!.length === 0) continue;
    const component = new Set<number>();
    const pending = [start];
    visited.add(start);
    while (pending.length > 0) {
      const modelIndex = pending.pop()!;
      component.add(modelIndex);
      for (const neighbor of neighbors[modelIndex]!) {
        if (visited.has(neighbor)) continue;
        visited.add(neighbor);
        pending.push(neighbor);
      }
    }
    if (component.size > largest.size) largest = component;
  }
  return largest;
}

/**
 * Each edge asks `rating[left] - rating[right]` to approximate its observed `difference`, with disagreement penalized by `weight`.
 * The weighted least-squares normal equations are `(BᵀWB + εI)θ = BᵀWd`, where `BᵀWB` is the weighted graph Laplacian.
 * Conjugate gradient applies that Laplacian straight from the edge list, so no dense model-by-model matrix is allocated.
 * The small ridge term fixes the graph's otherwise arbitrary common offset and gives isolated model slots a zero rating; only rating differences are meaningful.
 */
function fitGraphRatings(modelCount: number, edges: readonly PairwiseEdge[]): number[] {
  const ridge = 1e-8;
  const rightHandSide = Array(modelCount).fill(0) as number[];
  for (const edge of edges) {
    const amount = edge.weight * edge.difference;
    rightHandSide[edge.left] = rightHandSide[edge.left]! + amount;
    rightHandSide[edge.right] = rightHandSide[edge.right]! - amount;
  }
  const multiply = (values: readonly number[]) => {
    const result = values.map((value) => ridge * value);
    for (const edge of edges) {
      const difference = edge.weight * (values[edge.left]! - values[edge.right]!);
      result[edge.left] = result[edge.left]! + difference;
      result[edge.right] = result[edge.right]! - difference;
    }
    return result;
  };
  const ratings = Array(modelCount).fill(0) as number[];
  const residual = [...rightHandSide];
  const direction = [...residual];
  let squaredResidual = dot(residual, residual);
  for (let iteration = 0; iteration < 1_000 && squaredResidual > 1e-14; iteration++) {
    const projection = multiply(direction);
    const denominator = dot(direction, projection);
    if (!(denominator > 0)) break;
    const alpha = squaredResidual / denominator;
    for (let index = 0; index < modelCount; index++) {
      ratings[index] = ratings[index]! + alpha * direction[index]!;
      residual[index] = residual[index]! - alpha * projection[index]!;
    }
    const nextSquaredResidual = dot(residual, residual);
    const beta = nextSquaredResidual / squaredResidual;
    for (let index = 0; index < modelCount; index++) {
      direction[index] = residual[index]! + beta * direction[index]!;
    }
    squaredResidual = nextSquaredResidual;
  }
  return ratings;
}

function dot(left: readonly number[], right: readonly number[]): number {
  return left.reduce((sum, value, index) => sum + value * right[index]!, 0);
}
