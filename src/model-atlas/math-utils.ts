/** Package-wide numeric and statistical primitives used across Model Atlas domains. */

export type NumberOrNull = number | null;

export type MinMaxRange = {
  min: number;
  max: number;
};

export type WeightedValue = {
  value: number | null;
  weight: number;
};

type FiniteWeightedValue = {
  value: number;
  weight: number;
};

/** Only number values count; unlike `asFiniteNumber`, a numeric string stays missing. */
export function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function positiveFiniteNumber(value: unknown): number | null {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

export function nonnegativeFiniteNumber(value: unknown): number | null {
  if (value == null || value === "") {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

/** A source's 95% interval as one standard error, `(1922.9, 1961.8)` → `9.92`; null unless both bounds are numbers. */
export function standardErrorFrom95Interval(lower: unknown, upper: unknown): number | null {
  const [low, high] = [finiteNumber(lower), finiteNumber(upper)];
  return low == null || high == null ? null : (high - low) / (2 * 1.96);
}

export function meanOfFinite(values: Array<number | null>): number | null {
  const finite = finiteValues(values);
  if (finite.length === 0) {
    return null;
  }
  return finite.reduce((sum, value) => sum + value, 0) / finite.length;
}

function finiteValues(values: ReadonlyArray<number | null | undefined>): number[] {
  return values.filter((value): value is number => value != null && Number.isFinite(value));
}

export function clamp(value: number, minValue: number, maxValue: number) {
  return Math.max(minValue, Math.min(maxValue, value));
}

export function clamp01(value: number) {
  return clamp(value, 0, 1);
}

/** Pearson correlation needs paired arrays with at least two observations; a constant coordinate has no defined correlation. */
export function pearsonCorrelation(
  left: readonly number[],
  right: readonly number[],
): number | null {
  if (left.length !== right.length || left.length < 2) return null;
  const leftMean = left.reduce((sum, value) => sum + value, 0) / left.length;
  const rightMean = right.reduce((sum, value) => sum + value, 0) / right.length;
  let covariance = 0;
  let leftVariance = 0;
  let rightVariance = 0;
  for (const [index, value] of left.entries()) {
    const leftOffset = value - leftMean;
    const rightOffset = (right[index] ?? rightMean) - rightMean;
    covariance += leftOffset * rightOffset;
    leftVariance += leftOffset * leftOffset;
    rightVariance += rightOffset * rightOffset;
  }
  const denominator = Math.sqrt(leftVariance * rightVariance);
  return denominator === 0 ? null : covariance / denominator;
}

/** Prepare finite reference bounds once so a population can be normalized without rescanning it for every value. */
export function minMaxRange(values: ReadonlyArray<number | null>): MinMaxRange | null {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (value == null || !Number.isFinite(value)) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return min === Infinity ? null : { min, max };
}

/** Map reference bounds to 0–1 without clamping; missing inputs stay missing, and equal bounds map every value to 1. */
export function linearScale(range: MinMaxRange | null, value: number | null): number | null {
  if (value == null || range == null) return null;
  if (range.max === range.min) return 1;
  return (value - range.min) / (range.max - range.min);
}

/** Express linear scaling in 0–100 score units while retaining missing values and unclamped extrapolation. */
export function linearScore(range: MinMaxRange | null, value: number | null): number | null {
  const position = linearScale(range, value);
  return position == null ? null : position * 100;
}

/** Scores land on 0–100, with `"lower"` putting the smallest value at 100; nonfinite inputs stay `null`. */
export function minMaxScores(
  values: ReadonlyArray<number | null>,
  direction: "higher" | "lower",
): Array<number | null> {
  const directionMultiplier = direction === "higher" ? 1 : -1;
  const directedValues = values.map((value) =>
    value != null && Number.isFinite(value) ? directionMultiplier * value : null,
  );
  const range = minMaxRange(directedValues);
  return directedValues.map((value) => linearScore(range, value));
}

/** Min-max normalize against weighted anchors while winsorizing only the favorable tail, preparing the anchors once for every value scored. */
export function winsorizedMinMaxScorer(
  calibrationValues: readonly WeightedValue[],
  direction: "higher" | "lower",
  tailShare: number,
): (value: number | null) => number | null {
  const boundedTailShare = Math.min(0.5, clamp01(tailShare));
  const quantile = weightedQuantileFunction(calibrationValues);
  const lower = quantile(direction === "lower" ? boundedTailShare : 0);
  const upper = quantile(direction === "higher" ? 1 - boundedTailShare : 1);
  return (value) => {
    if (lower == null || upper == null || value == null || !Number.isFinite(value)) {
      return null;
    }
    if (upper <= lower) {
      return 100;
    }
    const normalized = (clamp(value, lower, upper) - lower) / (upper - lower);
    return 100 * (direction === "higher" ? normalized : 1 - normalized);
  };
}

/** Log raw positive inputs before min-max normalization in the requested direction. */
export function logInputMinMaxScores(
  values: ReadonlyArray<number | null>,
  direction: "higher" | "lower",
): Array<number | null> {
  return minMaxScores(
    values.map((value) =>
      value != null && Number.isFinite(value) && value > 0 ? Math.log(value) : null,
    ),
    direction,
  );
}

export function weightedMeanOfFinite(parts: WeightedValue[]): number | null {
  const finiteParts = parts.filter(
    (part): part is { value: number; weight: number } =>
      part.value != null &&
      Number.isFinite(part.value) &&
      Number.isFinite(part.weight) &&
      part.weight > 0,
  );
  if (finiteParts.length === 0) {
    return null;
  }
  const totalWeight = finiteParts.reduce((sum, part) => sum + part.weight, 0);
  if (totalWeight === 0) {
    return null;
  }
  return finiteParts.reduce((sum, part) => sum + part.value * part.weight, 0) / totalWeight;
}

/** Convert unequal positive weights into the equivalent count of equally weighted observations. */
export function effectiveCount(weights: readonly number[]): number {
  const finiteWeights = weights.filter((weight) => Number.isFinite(weight) && weight > 0);
  const totalWeight = finiteWeights.reduce((sum, weight) => sum + weight, 0);
  const squaredWeightTotal = finiteWeights.reduce((sum, weight) => sum + weight ** 2, 0);
  return squaredWeightTotal > 0 ? totalWeight ** 2 / squaredWeightTotal : 0;
}

/** Combine finite positive weights for equal values while retaining first-seen value order. */
function aggregateWeightedValues(parts: readonly WeightedValue[]): FiniteWeightedValue[] {
  const weightByValue = new Map<number, number>();
  for (const part of parts) {
    if (
      part.value == null ||
      !Number.isFinite(part.value) ||
      !Number.isFinite(part.weight) ||
      part.weight <= 0
    ) {
      continue;
    }
    weightByValue.set(part.value, (weightByValue.get(part.value) ?? 0) + part.weight);
  }
  return [...weightByValue].map(([value, weight]) => ({ value, weight }));
}

/** Generalize the empirical less-than-or-equal percentile to weighted observations, aggregating the distribution once for every value ranked. */
export function weightedPercentileRanker(
  parts: readonly WeightedValue[],
): (value: number | null) => number | null {
  const observations = aggregateWeightedValues(parts);
  const totalWeight = observations.reduce((sum, observation) => sum + observation.weight, 0);
  return (value) => {
    if (value == null || !Number.isFinite(value) || totalWeight <= 0) {
      return null;
    }
    const lessOrEqualWeight = observations.reduce(
      (sum, observation) => (observation.value <= value ? sum + observation.weight : sum),
      0,
    );
    return Number(((100 * lessOrEqualWeight) / totalWeight).toFixed(4));
  };
}

/** Invert cumulative weight without spreading tied mass across gaps; average adjacent values only at an exact mass boundary. */
export function weightedQuantile(parts: readonly WeightedValue[], quantile: number): number | null {
  return weightedQuantileFunction(parts)(quantile);
}

/** `weightedQuantile` for many quantiles of one distribution, aggregating and sorting it once. */
export function weightedQuantileFunction(
  parts: readonly WeightedValue[],
): (quantile: number) => number | null {
  const observations = aggregateWeightedValues(parts).sort(
    (left, right) => left.value - right.value,
  );
  const totalWeight = observations.reduce((sum, observation) => sum + observation.weight, 0);
  const tolerance = Number.EPSILON * totalWeight * 8;
  return (quantile) => {
    if (observations.length === 0) {
      return null;
    }
    if (quantile <= 0) return observations[0]!.value;
    if (quantile >= 1) return observations.at(-1)!.value;
    const targetWeight = clamp01(quantile) * totalWeight;
    let cumulativeWeight = 0;
    for (const [index, observation] of observations.entries()) {
      cumulativeWeight += observation.weight;
      if (targetWeight < cumulativeWeight - tolerance) return observation.value;
      if (Math.abs(targetWeight - cumulativeWeight) <= tolerance) {
        const next = observations[index + 1];
        return next == null ? observation.value : (observation.value + next.value) / 2;
      }
    }
    return observations.at(-1)!.value;
  };
}

/** Locate observed values at the middle of their cumulative mass; values in a gap share its cumulative boundary. */
export function weightedQuantileRank(
  parts: readonly WeightedValue[],
  value: number | null,
): number | null {
  return weightedQuantileRanker(parts)(value);
}

/** `weightedQuantileRank` for many values against one distribution, aggregating it once. */
export function weightedQuantileRanker(
  parts: readonly WeightedValue[],
): (value: number | null) => number | null {
  const observations = aggregateWeightedValues(parts);
  const totalWeight = observations.reduce((sum, observation) => sum + observation.weight, 0);
  return (value) => {
    if (value == null || !Number.isFinite(value)) {
      return null;
    }
    if (totalWeight <= 0) return null;
    const rankWeight = observations.reduce(
      (sum, observation) =>
        sum +
        (observation.value < value
          ? observation.weight
          : observation.value === value
            ? observation.weight / 2
            : 0),
      0,
    );
    return (100 * rankWeight) / totalWeight;
  };
}

export function weightedMedianOfFinite(parts: readonly WeightedValue[]): number | null {
  return weightedQuantile(parts, 0.5);
}

export function quantileFromSorted(values: number[], quantile: number): number | null {
  if (values.length === 0) {
    return null;
  }
  if (values.length === 1) {
    return values[0] ?? null;
  }
  const clampedQuantile = Math.min(1, Math.max(0, quantile));
  const index = (values.length - 1) * clampedQuantile;
  const lowerIndex = Math.floor(index);
  const upperIndex = Math.ceil(index);
  if (lowerIndex === upperIndex) {
    return values[lowerIndex] ?? null;
  }
  const lowerValue = values[lowerIndex];
  const upperValue = values[upperIndex];
  if (lowerValue == null || upperValue == null) {
    return null;
  }
  const ratio = index - lowerIndex;
  return lowerValue + (upperValue - lowerValue) * ratio;
}

export function medianOfFinite(values: ReadonlyArray<number | null | undefined>): number | null {
  return quantileFromSorted(
    finiteValues(values).sort((left, right) => left - right),
    0.5,
  );
}

/** Rank of `target` among `values`, highest first: equal values share a rank and the next rank skips past them (1, 2, 2, 4). */
export function competitionRank(values: readonly number[], target: number): number {
  return 1 + values.filter((value) => value > target).length;
}

export function gaussianWeight(leftValue: number, rightValue: number, sigma: number): number {
  return Math.exp(-0.5 * ((leftValue - rightValue) / sigma) ** 2);
}

export function smoothstep(ratio: number): number {
  const clampedRatio = clamp(ratio, 0, 1);
  return clampedRatio * clampedRatio * (3 - 2 * clampedRatio);
}

/** Progress from 0 to 1 that starts fast and settles. */
export function easeOut(progress: number) {
  return 1 - (1 - clamp01(progress)) ** 3;
}

/**
 * A smooth curve through `points`, `[at, value]` pairs in ascending `at`, held level beyond either end.
 * A monotone cubic (Fritsch–Carlson) passes through every point and never swings past one, so it turns only where the points do.
 */
export function monotoneCurve(points: readonly (readonly [at: number, value: number])[]) {
  const [firstAt, firstValue] = points[0]!;
  const [lastAt, lastValue] = points.at(-1)!;
  const secants = points.slice(1).map(([at, value], index) => {
    const [fromAt, fromValue] = points[index]!;
    return at > fromAt ? (value - fromValue) / (at - fromAt) : 0;
  });
  const slopes = points.map((_, index) => {
    const before = secants[index - 1];
    const after = secants[index];
    if (before == null) return after ?? 0;
    if (after == null) return before;
    return before * after <= 0 ? 0 : (before + after) / 2;
  });
  secants.forEach((secant, index) => {
    if (secant === 0) {
      slopes[index] = 0;
      slopes[index + 1] = 0;
      return;
    }
    const start = slopes[index]! / secant;
    const end = slopes[index + 1]! / secant;
    const size = start * start + end * end;
    if (size > 9) {
      const scale = 3 / Math.sqrt(size);
      slopes[index] = scale * start * secant;
      slopes[index + 1] = scale * end * secant;
    }
  });
  return (at: number): number => {
    if (at <= firstAt) return firstValue;
    if (at >= lastAt) return lastValue;
    const index = points.findIndex(([pointAt]) => at <= pointAt);
    const [beforeAt, beforeValue] = points[index - 1]!;
    const [afterAt, afterValue] = points[index]!;
    const span = afterAt - beforeAt;
    const t = (at - beforeAt) / span;
    return (
      (2 * t ** 3 - 3 * t ** 2 + 1) * beforeValue +
      (t ** 3 - 2 * t ** 2 + t) * span * slopes[index - 1]! +
      (-2 * t ** 3 + 3 * t ** 2) * afterValue +
      (t ** 3 - t ** 2) * span * slopes[index]!
    );
  };
}

/** Reads `curve` backwards over a span where it only rises or only falls: the first place it reaches a value, or `to` when it never does. */
export function inverseCurve(
  curve: (at: number) => number,
  { from, to }: { from: number; to: number },
) {
  const rises = curve(to) >= curve(from);
  return (value: number): number => {
    const reached = (at: number) => (rises ? curve(at) >= value : curve(at) <= value);
    if (reached(from)) return from;
    let [short, there] = [from, to];
    for (let step = 0; step < 40; step += 1) {
      const middle = (short + there) / 2;
      if (reached(middle)) there = middle;
      else short = middle;
    }
    return there;
  };
}
