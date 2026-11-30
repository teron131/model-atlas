/** Material change derivation owns each update's score moves, the model inputs behind them, the per-score cause and benchmark-alignment trail, and the change history assembled from the stored log. */

import { BENCHMARK_LABELS } from "../../benchmarks/catalog";
import type { BenchmarkCapability } from "../../benchmarks/factory";
import { benchmarkAllocation, benchmarkValue } from "../../benchmarks/registry";
import { competitionRank, pearsonCorrelation } from "../../math-utils";
import { asRecord, stableJson } from "../../runtime";
import type {
  ModelAtlasBenchmarkRankDriver,
  ModelAtlasChangeMark,
  ModelAtlasInputChange,
  ModelAtlasMetadata,
  ModelAtlasModel,
  ModelAtlasPayload,
  ModelAtlasScoreChange,
  ModelAtlasScoreChangeCause,
  ModelAtlasScoreKey,
  ModelAtlasScoreMove,
  ModelAtlasScoringChange,
  ModelAtlasTaskMetricValues,
  ModelAtlasVariantChanges,
} from "../types";

export type RefreshRunRow = {
  /** The refresh's start time in epoch seconds, which the change-history window is measured against. */
  refresh_id: number;
  previous_refresh_id: number | null;
  methodology_changed: boolean;
  /** Null when the earlier run's weights can't be read. */
  scoring_changes: ModelAtlasScoringChange[] | null;
  model_change_count: number;
  score_change_count: number;
};

/** One score's material move with that score's own causes and rank drivers, as the change history stores it. */
type ScoreChange = ModelAtlasScoreMove & {
  refresh_id: number;
  causes: ModelAtlasScoreChangeCause[];
  rank_drivers: ModelAtlasBenchmarkRankDriver[];
};

export type ModelScoreChangeRow = ScoreChange & {
  model_id: string;
  reasoning_effort: string;
};

/** The update-level facts of one variant's material update, stored once beside its per-score rows. */
export type ModelChangeDetailRow = {
  refresh_id: number;
  model_id: string;
  reasoning_effort: string;
  entry: ModelAtlasScoreChange["entry"];
  inputs: ModelAtlasInputChange[];
};

type RefreshChanges = {
  models: ModelAtlasModel[];
  refreshRunRows: readonly RefreshRunRow[];
  modelScoreChangeRows: readonly ModelScoreChangeRow[];
  modelChangeDetailRows: readonly ModelChangeDetailRow[];
};

type LoggedRefresh = Pick<
  RefreshRunRow,
  "refresh_id" | "previous_refresh_id" | "methodology_changed" | "scoring_changes"
>;

export type ChangeLog = {
  refreshRuns: readonly LoggedRefresh[];
  scoreChanges: readonly ModelScoreChangeRow[];
  details: readonly ModelChangeDetailRow[];
};

type ScorePolicy = {
  scoreKey: ModelAtlasScoreKey;
  scoreField: keyof ModelAtlasModel["scores"];
};

type BenchmarkScoring = Pick<
  ModelAtlasMetadata["scoring"],
  "intelligence_benchmark_keys" | "agentic_benchmark_keys" | "benchmark_portfolio"
>;

/** The benchmarks each score counts, with each one's weight in it. */
type BenchmarkAllocations = Readonly<Record<ModelAtlasScoreKey, ReadonlyMap<string, number>>>;

export const SCORE_POLICIES: readonly ScorePolicy[] = [
  { scoreKey: "intelligence", scoreField: "intelligence_score" },
  { scoreKey: "agentic", scoreField: "agentic_score" },
  { scoreKey: "speed", scoreField: "speed_score" },
  { scoreKey: "value", scoreField: "value_score" },
];

const SCORE_ORDER = new Map(SCORE_POLICIES.map(({ scoreKey }, index) => [scoreKey, index]));
const MATERIAL_SCORE_DELTA = 0.5;
const MATERIAL_RELATIVE_RANK_DELTA = 0.25;
const MATERIAL_SUPPORT_DELTA = 10;
const MIN_RANK_CORRELATION = 0.3;
const MIN_RANK_CORRELATION_MODELS = 5;
/** Inputs are compared at three significant digits, so differences the card cannot show are not reported as changes. */
const INPUT_SIGNIFICANT_DIGITS = 3;
const TASK_INPUTS = [
  { kind: "task_cost", field: "cost" },
  { kind: "task_time", field: "seconds" },
  { kind: "task_tokens", field: "tokens" },
] as const satisfies readonly {
  kind: ModelAtlasInputChange["kind"];
  field: keyof ModelAtlasTaskMetricValues;
}[];
const RESULT_CHANGE_ORDER = ["added", "revised", "removed"] as const;
export const CHANGE_HISTORY_SECONDS = 30 * 86_400;
const RECENT_CHANGE_MARKS = 12;

/**
 * Record only material adjacent changes while retaining the last material event across quiet refreshes.
 * `previousMethodology` is the fingerprint the previous checkpoint stored, because a payload read back from a checkpoint carries the current config's scoring; when the checkpoint stored none, the payload's scoring stands in.
 */
export function buildRefreshChanges(
  refreshId: number,
  previousRefreshId: number | null,
  previousPayload: ModelAtlasPayload | null | undefined,
  previousMethodology: string | null,
  currentModels: readonly ModelAtlasModel[],
  currentMetadata: Pick<ModelAtlasMetadata, "scoring" | "benchmark_versions">,
): RefreshChanges {
  const currentScoring = currentMetadata.scoring;
  const previousModels = previousPayload?.models ?? [];
  const methodologyChanged =
    previousPayload != null &&
    (previousMethodology ?? scoringMethodologyJson(previousPayload.metadata.scoring)) !==
      scoringMethodologyJson(currentScoring);
  const currentAllocations = benchmarkAllocations(currentScoring);
  const scoringChanges =
    previousPayload == null || !methodologyChanged
      ? []
      : allocationChanges(
          previousMethodology == null
            ? benchmarkAllocations(previousPayload.metadata.scoring)
            : storedAllocations(previousMethodology),
          currentAllocations,
        );
  const versionChanges = changedVersions(
    previousPayload?.metadata.benchmark_versions ?? {},
    currentMetadata.benchmark_versions ?? {},
  );
  const previousByIdentity = new Map(
    previousModels.flatMap((model) => {
      const identity = modelIdentity(model);
      return identity == null ? [] : [[identity, model] as const];
    }),
  );
  const currentIdentitySet = new Set(
    currentModels.flatMap((model) => {
      const identity = modelIdentity(model);
      return identity == null ? [] : [identity];
    }),
  );
  const stableIdentitySet = new Set(
    [...previousByIdentity.keys()].filter((identity) => currentIdentitySet.has(identity)),
  );
  const previousStableRanks = scoreRanks(
    previousModels.filter((model) => {
      const identity = modelIdentity(model);
      return identity != null && stableIdentitySet.has(identity);
    }),
  );
  const currentStableRanks = scoreRanks(
    currentModels.filter((model) => {
      const identity = modelIdentity(model);
      return identity != null && stableIdentitySet.has(identity);
    }),
  );
  const currentRanks = scoreRanks(currentModels);
  const previousModelIds = new Set(previousModels.map((model) => model.id));
  const modelScoreChangeRows: ModelScoreChangeRow[] = [];
  const modelChangeDetailRows: ModelChangeDetailRow[] = [];
  const latestChangeByIdentity = new Map<string, ModelAtlasScoreChange>();

  if (previousPayload != null) {
    for (const model of currentModels) {
      const identity = modelIdentity(model);
      if (identity == null || model.id == null) {
        continue;
      }
      const previousModel = previousByIdentity.get(identity);
      const changes = SCORE_POLICIES.flatMap((policy) => {
        const rankKey = rankIdentity(identity, policy.scoreKey);
        const change = scoreChange(
          refreshId,
          model,
          previousModel,
          policy,
          previousModel == null ? null : (previousStableRanks.get(rankKey) ?? null),
          previousModel == null
            ? (currentRanks.get(rankKey) ?? null)
            : (currentStableRanks.get(rankKey) ?? null),
          currentScoring,
          methodologyChanged,
          currentModels,
        );
        return change == null ? [] : [change];
      });
      for (const change of changes) {
        modelScoreChangeRows.push({
          ...change,
          model_id: model.id,
          reasoning_effort: model.reasoning_effort ?? "",
        });
      }
      const [primaryChange, ...otherChanges] = [...changes].sort(compareChangeImpact);
      if (primaryChange != null) {
        const entry =
          previousModel != null ? null : previousModelIds.has(model.id) ? "variant" : "model";
        const inputs =
          previousModel == null
            ? []
            : inputChanges(model, previousModel, currentAllocations, versionChanges);
        modelChangeDetailRows.push({
          refresh_id: refreshId,
          model_id: model.id,
          reasoning_effort: model.reasoning_effort ?? "",
          entry,
          inputs,
        });
        latestChangeByIdentity.set(
          identity,
          scoreUpdate([primaryChange, ...otherChanges], {
            entry,
            methodology_changed: methodologyChanged,
            scoring_changes: scoringChanges,
            inputs,
          }),
        );
      }
    }
  }

  const models = currentModels.map((model) => {
    const identity = modelIdentity(model);
    const previousChange =
      identity == null ? null : previousByIdentity.get(identity)?.latest_change;
    return {
      ...model,
      latest_change:
        identity == null ? null : (latestChangeByIdentity.get(identity) ?? previousChange ?? null),
    };
  });
  const changedModelCount = new Set(
    modelScoreChangeRows.map(({ model_id, reasoning_effort }) =>
      variantKey(model_id, reasoning_effort),
    ),
  ).size;
  return {
    models,
    refreshRunRows: [
      {
        refresh_id: refreshId,
        previous_refresh_id: previousRefreshId,
        methodology_changed: methodologyChanged,
        scoring_changes: scoringChanges,
        model_change_count: changedModelCount,
        score_change_count: modelScoreChangeRows.length,
      },
    ],
    modelScoreChangeRows,
    modelChangeDetailRows,
  };
}

/**
 * Assemble each variant's updates from the stored change log, oldest first.
 * Only refreshes on the newest refresh's chain of predecessors count, so a run that a later run replaced never appears, and the chain stops CHANGE_HISTORY_SECONDS before the newest refresh.
 * An update with no stored detail row carries null entry and inputs.
 */
export function buildChangeHistory({
  refreshRuns,
  scoreChanges,
  details,
}: ChangeLog): ModelAtlasVariantChanges[] {
  const runs = new Map(refreshRuns.map((run) => [run.refresh_id, run]));
  const newest = Math.max(...runs.keys());
  const chain = new Map<number, LoggedRefresh>();
  for (
    let run = runs.get(newest);
    run != null && run.refresh_id >= newest - CHANGE_HISTORY_SECONDS;
    run = run.previous_refresh_id == null ? undefined : runs.get(run.previous_refresh_id)
  ) {
    chain.set(run.refresh_id, run);
  }
  const detailByUpdate = new Map(details.map((detail) => [updateKey(detail), detail]));
  const updates = new Map<
    string,
    { run: LoggedRefresh; moves: [ModelScoreChangeRow, ...ModelScoreChangeRow[]] }
  >();
  for (const row of scoreChanges) {
    const run = chain.get(row.refresh_id);
    if (run != null) {
      const moves = updates.get(updateKey(row))?.moves;
      updates.set(updateKey(row), { run, moves: moves == null ? [row] : [...moves, row] });
    }
  }
  const variants = new Map<string, ModelAtlasVariantChanges>();
  for (const [key, { run, moves }] of updates) {
    const [{ model_id, reasoning_effort }] = moves;
    const detail = detailByUpdate.get(key);
    const identity = variantKey(model_id, reasoning_effort);
    const variant: ModelAtlasVariantChanges = variants.get(identity) ?? {
      model_id,
      reasoning_effort: reasoning_effort === "" ? null : reasoning_effort,
      updates: [],
    };
    variant.updates.push(
      scoreUpdate(moves.sort(compareChangeImpact), {
        entry: detail?.entry ?? null,
        methodology_changed: run.methodology_changed,
        scoring_changes: run.scoring_changes,
        inputs: detail?.inputs ?? null,
      }),
    );
    variants.set(identity, variant);
  }
  return [...variants.values()].map((variant) => ({
    ...variant,
    updates: variant.updates.sort((left, right) => left.refresh_id - right.refresh_id),
  }));
}

/** A variant's identity in the change log, which stores a model without a reasoning effort as "". */
export function variantKey(modelId: string, reasoningEffort: string | null): string {
  return `${modelId}\u0000${reasoningEffort ?? ""}`;
}

/** The scoring settings whose change marks a refresh's moves as methodology-driven, as stable JSON. */
export function scoringMethodologyJson(scoring: ModelAtlasMetadata["scoring"]): string {
  const intelligence = scoring.intelligence_scoring;
  return stableJson({
    intelligence_scoring: intelligence && {
      group_weights: intelligence.group_weights,
      pairwise_weight: intelligence.pairwise_weight,
    },
    intelligence_benchmark_keys: scoring.intelligence_benchmark_keys,
    agentic_benchmark_keys: scoring.agentic_benchmark_keys,
    benchmark_portfolio: scoring.benchmark_portfolio,
    agentic_token_modifier_cap: scoring.agentic_token_modifier_cap,
    snapshot_preservation_version: scoring.snapshot_preservation_version,
  });
}

function benchmarkAllocations(scoring: BenchmarkScoring): BenchmarkAllocations {
  const capability = (keys: readonly string[], name: BenchmarkCapability) =>
    new Map(keys.map((key) => [key, benchmarkAllocation(key, name, scoring.benchmark_portfolio)]));
  const resources = new Map(resourceBenchmarkKeys(scoring).map((key) => [key, 1]));
  return {
    intelligence: capability(scoring.intelligence_benchmark_keys, "intelligence"),
    agentic: capability(scoring.agentic_benchmark_keys, "agentic"),
    speed: resources,
    value: resources,
  };
}

/** Null when the fingerprint was stored in another shape, so a change to the fingerprint itself never reads as every benchmark's weight changing. */
function storedAllocations(methodology: string): BenchmarkAllocations | null {
  const scoring: unknown = JSON.parse(methodology);
  return isBenchmarkScoring(scoring) ? benchmarkAllocations(scoring) : null;
}

function isBenchmarkScoring(value: unknown): value is BenchmarkScoring {
  const { intelligence_benchmark_keys, agentic_benchmark_keys, benchmark_portfolio } =
    asRecord(value);
  return (
    [intelligence_benchmark_keys, agentic_benchmark_keys].every(
      (keys) => Array.isArray(keys) && keys.every((key) => typeof key === "string"),
    ) &&
    Object.values(asRecord(benchmark_portfolio)).every((entry) => {
      const { intelligence, agentic } = asRecord(asRecord(entry).dimensionLoadings);
      return typeof intelligence === "number" && typeof agentic === "number";
    })
  );
}

function allocationChanges(
  previous: BenchmarkAllocations | null,
  current: BenchmarkAllocations,
): ModelAtlasScoringChange[] | null {
  if (previous == null) {
    return null;
  }
  return SCORE_POLICIES.flatMap(({ scoreKey }) =>
    [...new Set([...previous[scoreKey].keys(), ...current[scoreKey].keys()])].flatMap((key) => {
      const before = previous[scoreKey].get(key) ?? null;
      const after = current[scoreKey].get(key) ?? null;
      return before === after
        ? []
        : [{ dimension: scoreKey, key, label: benchmarkLabel(key), before, after }];
    }),
  );
}

/** Benchmarks whose published version differs between two refreshes; one missing its version on either side takes no part. */
function changedVersions(
  previous: Readonly<Record<string, string>>,
  current: Readonly<Record<string, string>>,
): ReadonlyMap<string, { before: string; after: string }> {
  return new Map(
    Object.entries(current).flatMap(([key, after]) => {
      const before = previous[key];
      return before == null || before === after ? [] : [[key, { before, after }] as const];
    }),
  );
}

export function recentChangeMarks(
  updates: readonly ModelAtlasScoreChange[],
): ModelAtlasChangeMark[] {
  return updates
    .slice(-RECENT_CHANGE_MARKS)
    .map(({ refresh_id, dimension, score_delta }) => ({ refresh_id, dimension, score_delta }));
}

function updateKey(row: {
  refresh_id: number;
  model_id: string;
  reasoning_effort: string;
}): string {
  return `${row.refresh_id}\u0000${variantKey(row.model_id, row.reasoning_effort)}`;
}

/** Emit a material public score change only when score, stable-cohort rank, or evidence support crosses policy, then attach bounded explanations. */
function scoreChange(
  refreshId: number,
  current: ModelAtlasModel,
  previous: ModelAtlasModel | undefined,
  policy: ScorePolicy,
  rankBefore: number | null,
  rankAfter: number | null,
  scoring: ModelAtlasMetadata["scoring"],
  methodologyChanged: boolean,
  currentModels: readonly ModelAtlasModel[],
): ScoreChange | null {
  const scoreBefore = visibleScore(previous?.scores[policy.scoreField]);
  const scoreAfter = visibleScore(current.scores[policy.scoreField]);
  if (scoreAfter == null) {
    return null;
  }
  const scoreDelta = scoreBefore == null ? null : visibleScore(scoreAfter - scoreBefore);
  const scoreChanged = scoreBefore == null || scoreBefore !== scoreAfter;
  const rankChanged = rankBefore !== rankAfter;
  const evidenceSupportBefore = visibleEvidenceSupport(previous?.confidence[policy.scoreKey]);
  const evidenceSupportAfter = visibleEvidenceSupport(current.confidence[policy.scoreKey]);
  if (!scoreChanged && !rankChanged && evidenceSupportBefore === evidenceSupportAfter) {
    return null;
  }
  const change: ScoreChange = {
    refresh_id: refreshId,
    dimension: policy.scoreKey,
    score_before: scoreBefore,
    score_after: scoreAfter,
    score_delta: scoreDelta,
    rank_before: rankBefore,
    rank_after: rankAfter,
    confidence_before: evidenceSupportBefore,
    confidence_after: evidenceSupportAfter,
    causes: [],
    rank_drivers: [],
  };
  if (!isMaterialChange(change)) {
    return null;
  }
  return {
    ...change,
    causes: changeCauses(
      current,
      previous,
      policy,
      rankBefore,
      rankAfter,
      scoring,
      methodologyChanged,
    ),
    rank_drivers: rankDriversForModel(current, currentModels, policy, scoring),
  };
}

function isMaterialChange(change: ModelAtlasScoreMove): boolean {
  if (change.score_before == null) {
    return true;
  }
  if (Math.abs(change.score_delta ?? 0) >= MATERIAL_SCORE_DELTA) {
    return true;
  }
  if (change.rank_before != null && change.rank_after != null) {
    if (
      change.rank_before !== change.rank_after &&
      (change.rank_before === 1 || change.rank_after === 1)
    ) {
      return true;
    }
    if (
      Math.abs(change.rank_after - change.rank_before) /
        Math.min(change.rank_before, change.rank_after) >=
      MATERIAL_RELATIVE_RANK_DELTA
    ) {
      return true;
    }
  }
  return (
    change.confidence_before != null &&
    change.confidence_after != null &&
    Math.abs(change.confidence_after - change.confidence_before) >= MATERIAL_SUPPORT_DELTA
  );
}

/** Identify up to three benchmarks whose population rank tracks the current score, using one strongest effort variant per model. */
function rankDriversForModel(
  current: ModelAtlasModel,
  currentModels: readonly ModelAtlasModel[],
  policy: ScorePolicy,
  scoring: ModelAtlasMetadata["scoring"],
): ModelAtlasBenchmarkRankDriver[] {
  if (current.id == null || (policy.scoreKey !== "intelligence" && policy.scoreKey !== "agentic")) {
    return [];
  }
  const keys =
    policy.scoreKey === "intelligence"
      ? scoring.intelligence_benchmark_keys
      : scoring.agentic_benchmark_keys;
  const population = oneVariantPerModelPopulation(currentModels, current, policy.scoreField);
  return keys
    .flatMap((benchmarkKey) => {
      const observations = population.flatMap((model) => {
        const score = finiteNumber(model.scores[policy.scoreField]);
        const benchmark = benchmarkValue(model, benchmarkKey);
        return model.id == null || score == null || benchmark == null
          ? []
          : [{ modelId: model.id, score, benchmark }];
      });
      if (observations.length < MIN_RANK_CORRELATION_MODELS) {
        return [];
      }
      const target = observations.find(({ modelId }) => modelId === current.id);
      if (target == null) {
        return [];
      }
      const correlation = spearmanRankCorrelation(
        observations.map(({ score }) => score),
        observations.map(({ benchmark }) => benchmark),
      );
      if (correlation == null || correlation < MIN_RANK_CORRELATION) {
        return [];
      }
      return [
        {
          benchmark_key: benchmarkKey,
          label: benchmarkLabel(benchmarkKey),
          benchmark_rank: competitionRank(
            observations.map(({ benchmark }) => benchmark),
            target.benchmark,
          ),
          benchmark_model_count: observations.length,
          rank_correlation: Math.round(correlation * 100) / 100,
        },
      ];
    })
    .sort(
      (left, right) =>
        right.rank_correlation - left.rank_correlation ||
        left.benchmark_rank - right.benchmark_rank ||
        left.benchmark_key.localeCompare(right.benchmark_key),
    )
    .slice(0, 3);
}

function oneVariantPerModelPopulation(
  models: readonly ModelAtlasModel[],
  target: ModelAtlasModel,
  scoreField: keyof ModelAtlasModel["scores"],
): ModelAtlasModel[] {
  const byModelId = new Map<string, ModelAtlasModel>();
  for (const model of models) {
    if (model.id == null) {
      continue;
    }
    const selected = byModelId.get(model.id);
    if (
      model === target ||
      selected == null ||
      (selected !== target &&
        (finiteNumber(model.scores[scoreField]) ?? Number.NEGATIVE_INFINITY) >
          (finiteNumber(selected.scores[scoreField]) ?? Number.NEGATIVE_INFINITY))
    ) {
      byModelId.set(model.id, model);
    }
  }
  return [...byModelId.values()];
}

function spearmanRankCorrelation(left: number[], right: number[]): number | null {
  if (left.length !== right.length || left.length < 2) {
    return null;
  }
  const leftRanks = averageRanks(left);
  const rightRanks = averageRanks(right);
  return pearsonCorrelation(leftRanks, rightRanks);
}

function averageRanks(values: number[]): number[] {
  const indexes = values
    .map((_, index) => index)
    .sort((left, right) => values[right]! - values[left]!);
  const ranks = Array<number>(values.length);
  for (let start = 0; start < indexes.length;) {
    let end = start + 1;
    while (end < indexes.length && values[indexes[end]!] === values[indexes[start]!]) {
      end += 1;
    }
    const averageRank = (start + 1 + end) / 2;
    for (let index = start; index < end; index += 1) {
      ranks[indexes[index]!] = averageRank;
    }
    start = end;
  }
  return ranks;
}

/** Explain a material score change with bounded rank, methodology, evidence, and coverage causes, falling back to relative peer movement. */
function changeCauses(
  current: ModelAtlasModel,
  previous: ModelAtlasModel | undefined,
  policy: ScorePolicy,
  rankBefore: number | null,
  rankAfter: number | null,
  scoring: ModelAtlasMetadata["scoring"],
  methodologyChanged: boolean,
): ModelAtlasScoreChangeCause[] {
  if (previous == null) {
    return [
      {
        kind: "model",
        label:
          rankAfter === 1 ? "New model entered at #1" : `New model entered at #${rankAfter ?? "—"}`,
      },
    ];
  }
  const causes: ModelAtlasScoreChangeCause[] = [];
  const rankCause = stableRankCause(rankBefore, rankAfter);
  if (rankCause != null) {
    causes.push(rankCause);
  }
  if (methodologyChanged) {
    causes.push({ kind: "methodology", label: "Scoring methodology changed" });
  }
  const evidenceLabels = changedEvidenceLabels(current, previous, policy.scoreKey, scoring);
  if (evidenceLabels.length > 0) {
    const visibleLabels = evidenceLabels.slice(0, 2);
    const remainder = evidenceLabels.length - visibleLabels.length;
    causes.push({
      kind: "evidence",
      label: `Evidence: ${visibleLabels.join(", ")}${remainder > 0 ? ` +${remainder}` : ""}`,
    });
  }
  const beforeSupport = visibleEvidenceSupport(previous.confidence[policy.scoreKey]);
  const afterSupport = visibleEvidenceSupport(current.confidence[policy.scoreKey]);
  if (beforeSupport !== afterSupport) {
    causes.push({
      kind: "coverage",
      label: `Evidence support ${formatSupport(beforeSupport)} → ${formatSupport(afterSupport)}`,
    });
  }
  if (causes.length === 0) {
    causes.push({ kind: "relative", label: "Peer comparison or rank shifted" });
  }
  return causes.slice(0, 3);
}

function stableRankCause(
  rankBefore: number | null,
  rankAfter: number | null,
): ModelAtlasScoreChangeCause | null {
  if (rankBefore == null || rankAfter == null || rankBefore === rankAfter) {
    return null;
  }
  if (rankAfter === 1) {
    return { kind: "relative", label: "Reached #1 within the stable cohort" };
  }
  if (rankBefore === 1) {
    return { kind: "relative", label: "Lost #1 within the stable cohort" };
  }
  return {
    kind: "relative",
    label: `Stable-cohort rank #${rankBefore} → #${rankAfter}`,
  };
}

function changedEvidenceLabels(
  current: ModelAtlasModel,
  previous: ModelAtlasModel,
  scoreKey: ModelAtlasScoreKey,
  scoring: ModelAtlasMetadata["scoring"],
): string[] {
  if (scoreKey === "intelligence" || scoreKey === "agentic") {
    const keys =
      scoreKey === "intelligence"
        ? scoring.intelligence_benchmark_keys
        : scoring.agentic_benchmark_keys;
    return keys
      .filter((key) => benchmarkValue(current, key) !== benchmarkValue(previous, key))
      .map(benchmarkLabel);
  }
  const labels: string[] = [];
  const resourceKeys = resourceBenchmarkKeys(scoring);
  const taskFields =
    scoreKey === "speed"
      ? ["seconds", "tokens", "input_tokens", "output_tokens"]
      : ["cost", "observed_cost", "cost_price_ratio"];
  for (const key of resourceKeys) {
    const currentMetrics = current.task_metrics?.[key];
    const previousMetrics = previous.task_metrics?.[key];
    const taskChanged = taskFields.some(
      (field) =>
        currentMetrics?.[field as keyof typeof currentMetrics] !==
        previousMetrics?.[field as keyof typeof previousMetrics],
    );
    const benchmarkChanged = benchmarkValue(current, key) !== benchmarkValue(previous, key);
    if (taskChanged || benchmarkChanged) {
      labels.push(benchmarkLabel(key));
    }
  }
  if (scoreKey === "speed" && stableJson(current.speed) !== stableJson(previous.speed)) {
    labels.push("Provider speed");
  }
  if (scoreKey === "value" && stableJson(current.cost) !== stableJson(previous.cost)) {
    labels.push("Provider price");
  }
  return [...new Set(labels)];
}

function resourceBenchmarkKeys(scoring: BenchmarkScoring): string[] {
  return Object.entries(scoring.benchmark_portfolio).flatMap(([key, entry]) =>
    entry.resourcePolicy == null ? [] : [key],
  );
}

/** An update as published, built one way for the latest change and the history: the headline move with its causes and rank drivers, then every move in impact order. */
function scoreUpdate(
  [headline, ...others]: readonly [ScoreChange, ...ScoreChange[]],
  facts: Pick<
    ModelAtlasScoreChange,
    "entry" | "methodology_changed" | "scoring_changes" | "inputs"
  >,
): ModelAtlasScoreChange {
  return {
    refresh_id: headline.refresh_id,
    ...scoreMove(headline),
    causes: headline.causes,
    rank_drivers: headline.rank_drivers,
    entry: facts.entry,
    methodology_changed: facts.methodology_changed,
    scoring_changes: facts.scoring_changes,
    scores: [headline, ...others].map(scoreMove),
    inputs: facts.inputs,
  };
}

function scoreMove(change: ScoreChange): ModelAtlasScoreMove {
  return {
    dimension: change.dimension,
    score_before: change.score_before,
    score_after: change.score_after,
    score_delta: change.score_delta,
    rank_before: change.rank_before,
    rank_after: change.rank_after,
    confidence_before: change.confidence_before,
    confidence_after: change.confidence_after,
  };
}

/** List the variant's own scored inputs that changed: benchmark results first, then per-task resources of benchmarks whose result held, then provider price and speed. */
function inputChanges(
  current: ModelAtlasModel,
  previous: ModelAtlasModel,
  allocations: BenchmarkAllocations,
  versionChanges: ReadonlyMap<string, { before: string; after: string }>,
): ModelAtlasInputChange[] {
  const benchmarkKeys = new Set(
    Object.values(allocations).flatMap((benchmarks) => [...benchmarks.keys()]),
  );
  const results = [...benchmarkKeys]
    .flatMap((key) =>
      changedInput(
        "result",
        key,
        benchmarkLabel(key),
        benchmarkValue(previous, key),
        benchmarkValue(current, key),
      ),
    )
    .sort(
      (left, right) =>
        RESULT_CHANGE_ORDER.indexOf(resultChange(left)) -
          RESULT_CHANGE_ORDER.indexOf(resultChange(right)) || left.label.localeCompare(right.label),
    );
  const changedResultKeys = new Set(results.map(({ key }) => key));
  const resources = [...allocations.value.keys()]
    .filter((key) => !changedResultKeys.has(key))
    .flatMap((key) =>
      TASK_INPUTS.flatMap(({ kind, field }) =>
        changedInput(
          kind,
          key,
          benchmarkLabel(key),
          finiteNumber(previous.task_metrics?.[key]?.[field]),
          finiteNumber(current.task_metrics?.[key]?.[field]),
        ),
      ),
    );
  const provider = [
    changedInput(
      "provider_price",
      "blended_price",
      "Blended price",
      finiteNumber(previous.cost?.blended_price),
      finiteNumber(current.cost?.blended_price),
    ),
    changedInput(
      "provider_speed",
      "throughput",
      "Throughput",
      finiteNumber(previous.speed.throughput_tokens_per_second_median),
      finiteNumber(current.speed.throughput_tokens_per_second_median),
    ),
    changedInput(
      "provider_latency",
      "latency",
      "Latency",
      finiteNumber(previous.speed.latency_seconds_median),
      finiteNumber(current.speed.latency_seconds_median),
    ),
    changedInput(
      "provider_latency",
      "e2e_latency",
      "End-to-end latency",
      finiteNumber(previous.speed.e2e_latency_seconds_median),
      finiteNumber(current.speed.e2e_latency_seconds_median),
    ),
  ].flat();
  return [...results, ...resources, ...provider].map(({ before, after, ...input }) => ({
    ...input,
    scores: benchmarkScores(input.kind, input.key, allocations),
    versions: input.kind === "result" ? (versionChanges.get(input.key) ?? null) : null,
    before,
    after,
  }));
}

function benchmarkScores(
  kind: ModelAtlasInputChange["kind"],
  key: string,
  allocations: BenchmarkAllocations,
): ModelAtlasScoreKey[] | null {
  if (kind === "result") {
    return SCORE_POLICIES.flatMap(({ scoreKey }) =>
      allocations[scoreKey].has(key) ? [scoreKey] : [],
    );
  }
  // Tokens stand in for an unreported time, and adjust the Agentic benchmarks that report them.
  if (kind === "task_tokens") {
    return allocations.agentic.has(key) ? ["agentic", "speed"] : ["speed"];
  }
  return null;
}

function changedInput(
  kind: ModelAtlasInputChange["kind"],
  key: string,
  label: string,
  before: number | null,
  after: number | null,
): Omit<ModelAtlasInputChange, "scores" | "versions">[] {
  const same =
    before == null || after == null
      ? before === after
      : before.toPrecision(INPUT_SIGNIFICANT_DIGITS) ===
        after.toPrecision(INPUT_SIGNIFICANT_DIGITS);
  return same ? [] : [{ kind, key, label, before, after }];
}

function resultChange(
  input: Pick<ModelAtlasInputChange, "before" | "after">,
): (typeof RESULT_CHANGE_ORDER)[number] {
  return input.before == null ? "added" : input.after == null ? "removed" : "revised";
}

function scoreRanks(models: readonly ModelAtlasModel[]): Map<string, number> {
  const ranks = new Map<string, number>();
  for (const policy of SCORE_POLICIES) {
    const ranked = models
      .flatMap((model) => {
        const identity = modelIdentity(model);
        const score = finiteNumber(model.scores[policy.scoreField]);
        return identity == null || score == null ? [] : [{ identity, score }];
      })
      .sort(
        (left, right) => right.score - left.score || left.identity.localeCompare(right.identity),
      );
    let previousScore: number | null = null;
    let previousRank = 0;
    for (const [index, row] of ranked.entries()) {
      const rank = row.score === previousScore ? previousRank : index + 1;
      ranks.set(rankIdentity(row.identity, policy.scoreKey), rank);
      previousScore = row.score;
      previousRank = rank;
    }
  }
  return ranks;
}

function compareChangeImpact(left: ModelAtlasScoreMove, right: ModelAtlasScoreMove): number {
  if (left.score_before == null && right.score_before == null) {
    const entryRankImpact =
      (left.rank_after ?? Number.MAX_SAFE_INTEGER) - (right.rank_after ?? Number.MAX_SAFE_INTEGER);
    if (entryRankImpact !== 0) {
      return entryRankImpact;
    }
  }
  const scoreImpact = Math.abs(right.score_delta ?? 0) - Math.abs(left.score_delta ?? 0);
  if (scoreImpact !== 0) {
    return scoreImpact;
  }
  const rankImpact = rankMovementImpact(right) - rankMovementImpact(left);
  return rankImpact !== 0
    ? rankImpact
    : (SCORE_ORDER.get(left.dimension) ?? 0) - (SCORE_ORDER.get(right.dimension) ?? 0);
}

function rankMovementImpact(change: ModelAtlasScoreMove): number {
  if (change.rank_after == null) {
    return 0;
  }
  if (change.rank_before == null) {
    return 1 / change.rank_after;
  }
  if (change.rank_before === change.rank_after) {
    return 0;
  }
  if (change.rank_before === 1 || change.rank_after === 1) {
    return 1;
  }
  return (
    Math.abs(change.rank_after - change.rank_before) /
    Math.min(change.rank_before, change.rank_after)
  );
}

function modelIdentity(model: ModelAtlasModel): string | null {
  return model.id == null ? null : variantKey(model.id, model.reasoning_effort);
}

function rankIdentity(identity: string, scoreKey: ModelAtlasScoreKey): string {
  return `${identity}\u0000${scoreKey}`;
}

function benchmarkLabel(key: string): string {
  return (BENCHMARK_LABELS as Readonly<Record<string, string>>)[key] ?? key.replaceAll("_", " ");
}

function visibleScore(value: unknown): number | null {
  const number = finiteNumber(value);
  return number == null ? null : Math.round(number * 10) / 10;
}

function visibleEvidenceSupport(value: unknown): number | null {
  const number = finiteNumber(value);
  return number == null ? null : Math.round(number * 100);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function formatSupport(value: number | null): string {
  return value == null ? "—" : `${value}%`;
}
