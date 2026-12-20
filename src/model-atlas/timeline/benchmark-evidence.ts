/** Prepare diagnostic cells and validate shared-input predictors; inferred values never become calibration observations. */

import { calibrationObservations, distinctModelCount } from "../benchmarks/calibration-population";
import { scalePosition, valueAtScalePosition } from "../benchmarks/factory";
import { STAGE_CONFIG } from "../config/stage";
import { prepareBenchmarkImputation } from "../pipeline/scores/imputation/benchmark";
import {
  hasUnresolvedVersion,
  type HistoricalBenchmark,
  type HistoricalDataset,
  isReferenceBenchmark,
  type TimelineEvidenceCell,
  type TimelineParameters,
  type TimelinePredictor,
} from "./schemas";

type TimelineRow = {
  id: string;
  name: string;
  reasoning_effort: string | null;
  /** Scoring-scale positions, because the imputer looks scales up by catalog key and Timeline's ids have none. */
  benchmarks: Record<string, number>;
};

const MIN_COMPONENT_INPUTS = 3;
const cache = new WeakMap<HistoricalDataset, Map<string, ReturnType<typeof buildEvidence>>>();

/** Both capabilities share diagnostic cells; immutable releases and parameter sets define the cache boundary. */
export function prepareTimelineBenchmarkEvidence(
  data: HistoricalDataset,
  parameters: TimelineParameters,
): { cells: TimelineEvidenceCell[]; predictors: TimelinePredictor[] } {
  const key = JSON.stringify(parameters);
  if (data.prepared && JSON.stringify(data.prepared.parameters) === key)
    return data.prepared.evidence;
  const byParameters = cache.get(data) ?? new Map<string, ReturnType<typeof buildEvidence>>();
  if (!byParameters.has(key)) byParameters.set(key, buildEvidence(data, parameters));
  cache.set(data, byParameters);
  return byParameters.get(key)!;
}

function buildEvidence(data: HistoricalDataset, parameters: TimelineParameters) {
  const definitions = data.benchmarks.filter(
    (b) => !isReferenceBenchmark(b) && !hasUnresolvedVersion(b),
  );
  const tasks = definitions.filter((b) => b.kind === "task");
  const indexes = definitions.filter((b) => b.kind === "index");
  const byDefinition = new Map(definitions.map((b) => [b.id, b]));
  const raw = new Map(data.observations.map((o) => [o.modelId + "|" + o.benchmarkId, o]));
  const rows: TimelineRow[] = data.models.map((m) => ({
    id: m.id,
    name: m.name,
    reasoning_effort: m.effort,
    benchmarks: {},
  }));
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const observation of data.observations) {
    const definition = byDefinition.get(observation.benchmarkId);
    if (definition && isInformativeValue(definition, observation.value, parameters))
      byId.get(observation.modelId)!.benchmarks[definition.id] = scalePosition(
        observation.value,
        definition.logFloor,
      );
  }
  const predictors: TimelinePredictor[] = [];
  const cells: TimelineEvidenceCell[] = [];
  for (const task of tasks) {
    const related = tasks
      .filter(
        (b) =>
          b.id !== task.id &&
          Boolean(b.primary) === Boolean(task.primary) &&
          (b.weights.intelligence * task.weights.intelligence > 0 ||
            b.weights.agentic * task.weights.agentic > 0),
      )
      .sort((a, b) => a.id.localeCompare(b.id));
    const observed = rows.filter((row) => Number.isFinite(row.benchmarks[task.id]));
    const queryRows = rows.filter((row) => !raw.has(row.id + "|" + task.id));
    const baskets = new Map<string, { inputs: HistoricalBenchmark[]; rows: TimelineRow[] }>();
    for (const row of queryRows) {
      const inputs = related.filter((b) => row.benchmarks[b.id] != null);
      if (inputs.length < MIN_COMPONENT_INPUTS) continue;
      const key = inputs.map((b) => b.id).join("|");
      const basket = baskets.get(key);
      if (basket) basket.rows.push(row);
      else baskets.set(key, { inputs, rows: [row] });
    }
    const indexContexts = indexes
      .filter(
        (index) =>
          index.weights.intelligence * task.weights.intelligence > 0 ||
          index.weights.agentic * task.weights.agentic > 0,
      )
      .map((index) => {
        const predictor = prepareImputation(
          observed,
          task,
          [index],
          parameters,
          "index",
          queryRows,
        );
        predictors.push(predictor.details);
        return predictor;
      });
    const contexts = new Map<TimelineRow, ReturnType<typeof prepareImputation>>();
    for (const basket of baskets.values()) {
      const context = prepareImputation(
        observed,
        task,
        basket.inputs,
        parameters,
        "components",
        basket.rows,
      );
      if (context.details.models > 0) predictors.push(context.details);
      if (context.details.accepted) {
        for (const row of basket.rows) contexts.set(row, context);
      }
    }
    for (const row of rows) {
      const observation = raw.get(row.id + "|" + task.id);
      if (observation) {
        cells.push({
          modelId: row.id,
          benchmarkId: task.id,
          value: observation.value,
          observed: true,
          confidence: 1,
          informative: isInformativeValue(task, observation.value, parameters),
          inputs: [task.id],
          viaIndex: false,
        });
        continue;
      }
      // Correlated index versions compete for one fallback when the task context gives no usable prediction.
      const best =
        contexts.get(row)?.predict(row) ??
        indexContexts
          .flatMap((index) => index.predict(row) ?? [])
          .sort(
            (a, b) =>
              b.evidenceFactor - a.evidenceFactor || a.details.id.localeCompare(b.details.id),
          )[0];
      if (best)
        cells.push({
          modelId: row.id,
          benchmarkId: task.id,
          value: best.value,
          observed: false,
          confidence: best.evidenceFactor,
          informative: true,
          inputs: best.details.inputs,
          viaIndex: best.details.kind === "index",
        });
    }
  }
  return { cells, predictors };
}

/** Each donor observes the target and every requested input; unavailable versions never silently change its basket. Only `queryRows` are projected, so `predict` answers null for any other row. */
function prepareImputation(
  observed: TimelineRow[],
  target: HistoricalBenchmark,
  inputs: HistoricalBenchmark[],
  parameters: TimelineParameters,
  kind: TimelinePredictor["kind"],
  queryRows: TimelineRow[],
) {
  const donors = observed.filter((row) =>
    inputs.every((b) => Number.isFinite(row.benchmarks[b.id])),
  );
  const result = fitPredictor(
    donors,
    target,
    inputs,
    parameters.minModels,
    kind === "index" ? 1 : MIN_COMPONENT_INPUTS,
    queryRows,
  );
  const diagnostic = result?.imputationDiagnosticsByKey.get(target.id);
  const inputIds = inputs.map((b) => b.id);
  const details: TimelinePredictor = {
    id: `${target.id}|${inputIds.join("|")}`,
    inputs: inputIds,
    target: target.id,
    kind,
    models: diagnostic?.distinctModelCount ?? 0,
    error: diagnostic?.normalizedMedianAbsoluteError ?? null,
    baselineError: diagnostic?.normalizedBaselineMedianAbsoluteError ?? null,
    accepted:
      diagnostic?.imputationAllowed === true &&
      diagnostic.distinctModelCount >= parameters.minModels &&
      diagnostic.normalizedMedianAbsoluteError != null &&
      diagnostic.normalizedMedianAbsoluteError <= parameters.maxError &&
      diagnostic.normalizedBaselineMedianAbsoluteError != null &&
      diagnostic.normalizedMedianAbsoluteError <
        diagnostic.normalizedBaselineMedianAbsoluteError - 1e-9,
  };
  return {
    details,
    predict(row: TimelineRow) {
      if (!details.accepted) return null;
      const position = result?.imputationByModel.get(row)?.get(target.id);
      const evidenceFactor = result?.imputationFactorsByModel.get(row)?.get(target.id);
      if (position == null || evidenceFactor == null || evidenceFactor <= 0) return null;
      const value = valueAtScalePosition(position, target.logFloor);
      return isInformativeValue(target, value, parameters)
        ? { value, evidenceFactor, details }
        : null;
    },
  };
}

function fitPredictor(
  donors: TimelineRow[],
  target: HistoricalBenchmark,
  inputs: HistoricalBenchmark[],
  minModels: number,
  minimumEvidenceValues: number,
  queryRows: TimelineRow[],
) {
  if (donors.length < minModels) return null;
  const targets = calibrationObservations(donors, (row) => row.benchmarks[target.id]!);
  const targetValues = targets.map((row) => row.value);
  if (
    distinctModelCount(targets) < minModels ||
    Math.max(...targetValues) === Math.min(...targetValues)
  )
    return null;

  const definitions = [target, ...inputs];
  const intelligenceKeys = definitions.filter((b) => b.weights.intelligence > 0).map((b) => b.id);
  const agenticKeys = definitions.filter((b) => b.weights.agentic > 0).map((b) => b.id);
  const config = {
    ...STAGE_CONFIG.scoring,
    intelligenceBenchmarkKeys: intelligenceKeys,
    agenticBenchmarkKeys: agenticKeys,
    // Historical predictors use only their declared inputs; unrelated dashboard keys would rebuild empty ranges for every held-out model.
    intelligenceBenchmarkDisplayKeys: intelligenceKeys,
    agenticBenchmarkDisplayKeys: agenticKeys,
    benchmarkPortfolio: Object.fromEntries(
      definitions.map((b) => [
        b.id,
        {
          group: "frontier" as const,
          dimensionLoadings: b.weights,
        },
      ]),
    ),
  };
  const ranges = inputs.map(({ id }) => {
    const values = donors.map((row) => row.benchmarks[id]!);
    return { id, min: Math.min(...values), max: Math.max(...values) };
  });
  const inRange = queryRows.filter((row) =>
    ranges.every(({ id, min, max }) => {
      const value = row.benchmarks[id];
      return value != null && value >= min && value <= max;
    }),
  );
  return prepareBenchmarkImputation(donors, config, [target.id], minimumEvidenceValues, inRange);
}

/** Near-floor and near-ceiling scores stay measurements but are excluded from exact transfers: probability scores, and values under the archived `aa_intelligence_index` key read as percentages. */
export function isInformativeValue(
  benchmark: HistoricalBenchmark,
  value: number,
  parameters: TimelineParameters,
): boolean {
  if (!Number.isFinite(value)) return false;
  const percentage =
    benchmark.scale === "probability"
      ? value * 100
      : benchmark.key === "aa_intelligence_index"
        ? value
        : null;
  return (
    percentage == null ||
    (percentage > parameters.saturationLow && percentage < parameters.saturationHigh)
  );
}
