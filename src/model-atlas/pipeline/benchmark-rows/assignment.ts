/** Benchmark assignment attaches exact-effort results to observations and model-level results to one default variant. */

import {
  type BenchmarkObservationLookup,
  candidateModelKeys,
  findBenchmarkObservation,
} from "../../benchmarks/observation";
import {
  ARTIFICIAL_ANALYSIS_RESOURCE_PAGE_ADAPTERS,
  BENCHMARK_OBSERVATION_BINDINGS,
  type BenchmarkObservationDataKey,
  type BenchmarkRuntimeKeyFor,
  transformBenchmarkSourceValue,
} from "../../benchmarks/registry";
import { modelNameIdentityKey } from "../../identity";
import {
  type BenchmarkModelRow,
  canonicalModelKey,
  canonicalReasoningEffort,
  modelSlugFromModelId,
  normalizeModelToken,
  parseModelEffort,
  reasoningEffortRank,
} from "../../identity/normalization";
import { asRecord } from "../../runtime";
import { agentsLastExamBenchmarkScore } from "../../sources/agents-last-exam/leaderboard";
import {
  type ArtificialAnalysisBenchmarkResourceLookup,
  findArtificialAnalysisBenchmarkResourceRow,
} from "../../sources/artificial-analysis/benchmark-resources";
import type { ModelAtlasSourceData } from "../../sources/assembly";
import { findRiemannBenchScore } from "../../sources/surge/riemann-bench";
import type { ValsIndexModelScoreRow } from "../../sources/vals/index-benchmark";
import type { ModelAtlasScoringSources, ModelRow } from "../model-types";

type BenchmarkObservationLookups = {
  [Key in BenchmarkObservationDataKey]: Pick<ModelAtlasSourceData[Key], "rowsByModelName">;
};

export type BenchmarkAssignmentLookups = BenchmarkObservationLookups & {
  combinedBenchmarks?: ModelAtlasSourceData["combinedBenchmarks"];
  artificialAnalysisBenchmarkResources: Pick<
    ModelAtlasSourceData["artificialAnalysisBenchmarkResources"],
    "observationLookup" | "sourceDefaultLookup"
  >;
  arenaAgent: Pick<ModelAtlasSourceData["arenaAgent"], "rowsByModelName">;
  agentsLastExam: Pick<ModelAtlasSourceData["agentsLastExam"], "rowsByModelName">;
  aleBench: Pick<ModelAtlasSourceData["aleBench"], "rowsByModelName">;
  frontierCode: Pick<ModelAtlasSourceData["frontierCode"], "rowsByModelName">;
  riemannBench: Pick<ModelAtlasSourceData["riemannBench"], "rowsByModelName">;
  terminalBench: Pick<ModelAtlasSourceData["terminalBench"], "rowsByModelName">;
  valsIndex: Pick<ModelAtlasSourceData["valsIndex"], "rowsByModelName">;
  vendingBench2: Pick<ModelAtlasSourceData["vendingBench2"], "rowsByModelName">;
};

type AssignedBenchmarks = {
  benchmarks: Record<string, unknown>;
  scoringSources: NonNullable<ModelAtlasScoringSources>;
};

type StandaloneSourceRowResolver = <T extends BenchmarkModelRow>(
  rowsByModelName: ReadonlyMap<string, T>,
  candidateNames?: unknown[],
) => T | null;

type StandaloneBenchmarkContext = {
  assignedBenchmarks: AssignedBenchmarks;
  lookups: BenchmarkAssignmentLookups;
  modelNameCandidates: unknown[];
  resolveSourceRow: StandaloneSourceRowResolver;
};

type StandaloneBenchmarkOperation = (context: StandaloneBenchmarkContext) => void;

type StandaloneBenchmarkAdapter = {
  defaultVariant: StandaloneBenchmarkOperation;
  observation?: StandaloneBenchmarkOperation;
};

function benchmarkObservationLookup(
  lookups: BenchmarkAssignmentLookups,
  sourceDataKey: string,
): BenchmarkObservationLookup {
  const lookup = lookups[sourceDataKey as keyof BenchmarkAssignmentLookups] as
    | { rowsByModelName?: BenchmarkObservationLookup }
    | undefined;
  if (lookup?.rowsByModelName == null) {
    throw new Error(`Benchmark observation source-data lookup is missing: ${sourceDataKey}`);
  }
  return lookup.rowsByModelName;
}

function rowNameCandidates(row: ModelRow): unknown[] {
  return row.artificial_analysis_id != null
    ? [
        row.id,
        row.openrouter_id,
        modelSlugFromModelId(row.id),
        row.name,
        row.artificial_analysis_id,
        row.artificial_analysis_slug,
        row.artificial_analysis_alias,
      ]
    : [row.name];
}

/** Fill model-level benchmark gaps while preserving exact variant observations and direct source rows. */
function mergeVariantBenchmarkFields(
  baseFields: Record<string, unknown>,
  defaultVariantFields: Record<string, unknown>,
  scoringSources: NonNullable<ModelAtlasScoringSources>,
): Record<string, unknown> {
  const fields = { ...defaultVariantFields, ...baseFields };
  for (const [key, sourceRow] of Object.entries(scoringSources)) {
    if (asRecord(sourceRow).benchmark_key === key && key in defaultVariantFields) {
      fields[key] = defaultVariantFields[key];
    }
  }
  return fields;
}

function findSourceRow<T>(
  candidateNames: unknown[],
  rowsByModelName: ReadonlyMap<string, T>,
): T | null {
  const identityKeys = new Set<string>();
  for (const candidateName of candidateNames) {
    if (typeof candidateName !== "string" || candidateName.length === 0) {
      continue;
    }
    const row = rowsByModelName.get(normalizeModelToken(candidateName));
    if (row != null) {
      return row;
    }
    const identityKey = modelNameIdentityKey(candidateName);
    if (identityKey.length > 0) {
      identityKeys.add(identityKey);
    }
  }
  for (const [sourceName, row] of rowsByModelName) {
    const identityKey = modelNameIdentityKey(sourceName);
    if (identityKey.length > 0 && identityKeys.has(identityKey)) {
      return row;
    }
  }
  return null;
}

function findBaseModelSourceRow<T>(
  candidateNames: unknown[],
  rowsByModelName: ReadonlyMap<string, T>,
): T | null {
  const baseModelCandidates = candidateNames.map((candidateName) =>
    typeof candidateName === "string" ? parseModelEffort(candidateName).baseModel : candidateName,
  );
  return findSourceRow(baseModelCandidates, rowsByModelName);
}

function findEffortSourceRow<T extends BenchmarkModelRow>(
  candidateNames: unknown[],
  targetReasoningEffort: unknown,
  rowsByModelName: ReadonlyMap<string, T>,
): T | null {
  const effort = canonicalReasoningEffort(targetReasoningEffort);
  if (effort == null) {
    return findSourceRow(candidateNames, rowsByModelName);
  }
  const effortCandidates = candidateNames.flatMap((candidateName) => {
    if (typeof candidateName !== "string") {
      return [];
    }
    const baseModel = parseModelEffort(candidateName).baseModel;
    return [`${baseModel} (${effort})`];
  });
  const row = findSourceRow(effortCandidates, rowsByModelName);
  return row?.reasoning_effort === effort ? row : null;
}

/** Resolve an exact effort first, then allow only an effort-unspecified source row as its default fallback. */
function findDefaultSourceRow<T extends BenchmarkModelRow>(
  candidateNames: unknown[],
  targetReasoningEffort: unknown,
  rowsByModelName: ReadonlyMap<string, T>,
): T | null {
  const effort = canonicalReasoningEffort(targetReasoningEffort);
  if (effort == null) {
    return findBaseModelSourceRow(candidateNames, rowsByModelName);
  }
  const exactRow = findEffortSourceRow(candidateNames, effort, rowsByModelName);
  if (exactRow != null) {
    return exactRow;
  }
  const sourceDefaultRow = findBaseModelSourceRow(candidateNames, rowsByModelName);
  return canonicalReasoningEffort(sourceDefaultRow?.reasoning_effort) == null
    ? sourceDefaultRow
    : null;
}

function matchesExactReasoningEffort<T extends { reasoning_effort?: unknown }>(
  row: T | null,
  exactReasoningEffort: string | null | undefined,
): row is T {
  return (
    row != null &&
    (exactReasoningEffort === undefined ||
      canonicalReasoningEffort(row.reasoning_effort) === exactReasoningEffort)
  );
}

function assignValsIndex(assigned: AssignedBenchmarks, row: ValsIndexModelScoreRow | null): void {
  if (row == null) return;
  assigned.benchmarks.vals_index = row.score;
  assigned.scoringSources.vals_index = row;
}

function buildArtificialAnalysisBenchmarks(
  modelNameCandidates: unknown[],
  resourceLookup: ArtificialAnalysisBenchmarkResourceLookup,
  baseBenchmarks: Record<string, unknown> = {},
  exactReasoningEffort?: string | null,
): AssignedBenchmarks {
  const benchmarks: Record<string, unknown> = {};
  const scoringSources: NonNullable<ModelAtlasScoringSources> = {};
  for (const key of Object.keys(baseBenchmarks)) {
    const resourceRow = findArtificialAnalysisBenchmarkResourceRow(
      key,
      modelNameCandidates,
      resourceLookup,
    );
    if (matchesExactReasoningEffort(resourceRow, exactReasoningEffort)) {
      scoringSources[key] = resourceRow;
    }
  }
  for (const { benchmarkKey: key } of ARTIFICIAL_ANALYSIS_RESOURCE_PAGE_ADAPTERS) {
    const row = findArtificialAnalysisBenchmarkResourceRow(
      key,
      modelNameCandidates,
      resourceLookup,
    );
    if (!matchesExactReasoningEffort(row, exactReasoningEffort)) {
      continue;
    }
    benchmarks[key] = transformBenchmarkSourceValue(key, row.score);
    const scoringSourceKey: string = key;
    scoringSources[scoringSourceKey] = row;
  }
  return { benchmarks, scoringSources };
}

const addAleBench: StandaloneBenchmarkOperation = ({ assignedBenchmarks, lookups, ...context }) => {
  const row = context.resolveSourceRow(lookups.aleBench.rowsByModelName);
  if (row != null) {
    assignedBenchmarks.benchmarks.ale_bench = row.score;
    assignedBenchmarks.scoringSources.ale_bench = row;
  }
};

/** Adds FrontierCode only when the effort-matched source row is eligible for general-model scoring. */
const addFrontierCode: StandaloneBenchmarkOperation = ({
  assignedBenchmarks,
  lookups,
  ...context
}) => {
  const row = context.resolveSourceRow(lookups.frontierCode.rowsByModelName);
  if (row?.score_eligible === true) {
    assignedBenchmarks.benchmarks.frontier_code = row.score;
    assignedBenchmarks.scoringSources.frontier_code = row;
  }
};

/** Agents' Last Exam names some models by their provider-qualified id with "/" written as "-". */
const addAgentsLastExam: StandaloneBenchmarkOperation = ({
  assignedBenchmarks,
  lookups,
  modelNameCandidates,
  resolveSourceRow,
}) => {
  const row = resolveSourceRow(
    lookups.agentsLastExam.rowsByModelName,
    modelNameCandidates.flatMap((name) =>
      typeof name === "string" && name.includes("/") ? [name, name.replaceAll("/", "-")] : [name],
    ),
  );
  if (row != null) {
    assignedBenchmarks.benchmarks.agents_last_exam = agentsLastExamBenchmarkScore(row);
    assignedBenchmarks.scoringSources.agents_last_exam = row;
  }
};

/** Adds the strongest agent result for the exact model effort selected by the source projection. */
const addTerminalBench: StandaloneBenchmarkOperation = ({
  assignedBenchmarks,
  lookups,
  ...context
}) => {
  const row = context.resolveSourceRow(lookups.terminalBench.rowsByModelName);
  if (row != null) {
    assignedBenchmarks.benchmarks.terminal_bench = row.score;
    assignedBenchmarks.scoringSources.terminal_bench = row;
  }
};

const STANDALONE_BENCHMARK_ADAPTERS = {
  agents_last_exam: {
    defaultVariant: addAgentsLastExam,
    observation: addAgentsLastExam,
  },
  ale_bench: {
    defaultVariant: addAleBench,
    observation: addAleBench,
  },
  arena_agent: {
    defaultVariant: ({ assignedBenchmarks, lookups, modelNameCandidates, resolveSourceRow }) => {
      const row = findBaseModelSourceRow(modelNameCandidates, lookups.arenaAgent.rowsByModelName);
      if (row != null) {
        assignedBenchmarks.benchmarks.arena_agent = row.score;
        const resourceRow = resolveSourceRow(lookups.arenaAgent.rowsByModelName);
        // Model-level quality fallback does not make another effort's task cost an observation.
        assignedBenchmarks.scoringSources.arena_agent =
          resourceRow?.contender_name === row.contender_name
            ? row
            : { ...row, cost_per_task_usd: null };
      }
    },
    observation: ({ assignedBenchmarks, lookups, resolveSourceRow }) => {
      const row = resolveSourceRow(lookups.arenaAgent.rowsByModelName);
      if (row != null) {
        assignedBenchmarks.benchmarks.arena_agent = row.score;
        assignedBenchmarks.scoringSources.arena_agent = row;
      }
    },
  },
  frontier_code: {
    defaultVariant: addFrontierCode,
    observation: addFrontierCode,
  },
  terminal_bench: {
    defaultVariant: addTerminalBench,
    observation: addTerminalBench,
  },
  vending_bench_2: {
    defaultVariant: ({ assignedBenchmarks, lookups, modelNameCandidates }) => {
      const row = findBaseModelSourceRow(
        modelNameCandidates,
        lookups.vendingBench2.rowsByModelName,
      );
      if (row != null) {
        assignedBenchmarks.benchmarks.vending_bench_2 = row.final_balance_usd;
        assignedBenchmarks.scoringSources.vending_bench_2 = row;
      }
    },
    observation: ({ assignedBenchmarks, lookups, resolveSourceRow }) => {
      const row = resolveSourceRow(lookups.vendingBench2.rowsByModelName);
      if (row != null) {
        assignedBenchmarks.benchmarks.vending_bench_2 = row.final_balance_usd;
        assignedBenchmarks.scoringSources.vending_bench_2 = row;
      }
    },
  },
} satisfies Record<BenchmarkRuntimeKeyFor<"standalone">, StandaloneBenchmarkAdapter>;

function assignStandaloneBenchmarks(
  kind: keyof StandaloneBenchmarkAdapter,
  context: StandaloneBenchmarkContext,
): void {
  for (const adapter of Object.values(
    STANDALONE_BENCHMARK_ADAPTERS,
  ) as StandaloneBenchmarkAdapter[]) {
    adapter[kind]?.(context);
  }
}

/** Builds benchmarks for one matched effort observation from effort-specific sources. */
export function buildObservationBenchmarks(
  modelNameCandidates: unknown[],
  lookups: BenchmarkAssignmentLookups,
  baseBenchmarks: Record<string, unknown> = {},
  targetReasoningEffort: unknown = null,
): AssignedBenchmarks {
  const assignedBenchmarks = buildArtificialAnalysisBenchmarks(
    modelNameCandidates,
    lookups.artificialAnalysisBenchmarkResources.observationLookup,
    baseBenchmarks,
    canonicalReasoningEffort(targetReasoningEffort),
  );
  const targetEffort = canonicalReasoningEffort(targetReasoningEffort);
  if (targetEffort != null) {
    assignValsIndex(
      assignedBenchmarks,
      findEffortSourceRow(modelNameCandidates, targetEffort, lookups.valsIndex.rowsByModelName),
    );
  }
  for (const { benchmark, sourceDataKey } of BENCHMARK_OBSERVATION_BINDINGS) {
    const row = findBenchmarkObservation(
      modelNameCandidates,
      targetEffort,
      benchmarkObservationLookup(lookups, sourceDataKey),
    );
    if (
      row?.reasoning_effort == null ||
      canonicalReasoningEffort(row.reasoning_effort) !== targetEffort
    ) {
      continue;
    }
    assignedBenchmarks.benchmarks[benchmark] = transformBenchmarkSourceValue(
      benchmark,
      row.canonical_value,
    );
    assignedBenchmarks.scoringSources[benchmark] = row;
  }
  assignStandaloneBenchmarks("observation", {
    assignedBenchmarks,
    lookups,
    modelNameCandidates,
    resolveSourceRow: (rowsByModelName, candidateNames = modelNameCandidates) =>
      findEffortSourceRow(candidateNames, targetReasoningEffort, rowsByModelName),
  });
  assignCombinedBenchmarks(assignedBenchmarks, lookups, modelNameCandidates, targetEffort);
  return assignedBenchmarks;
}

/** Builds benchmarks for one default variant from source-default and effort-unspecified observations. */
export function buildDefaultVariantBenchmarks(
  modelNameCandidates: unknown[],
  lookups: BenchmarkAssignmentLookups,
  baseBenchmarks: Record<string, unknown> = {},
  targetReasoningEffort: unknown = null,
): AssignedBenchmarks {
  const assignedBenchmarks = buildArtificialAnalysisBenchmarks(
    modelNameCandidates,
    lookups.artificialAnalysisBenchmarkResources.sourceDefaultLookup,
    baseBenchmarks,
  );
  const { benchmarks, scoringSources } = assignedBenchmarks;
  for (const { benchmark, sourceDataKey } of BENCHMARK_OBSERVATION_BINDINGS) {
    const row = findBenchmarkObservation(
      modelNameCandidates,
      targetReasoningEffort,
      benchmarkObservationLookup(lookups, sourceDataKey),
    );
    if (row != null) {
      benchmarks[benchmark] = transformBenchmarkSourceValue(benchmark, row.canonical_value);
      scoringSources[benchmark] = row;
    }
  }
  assignStandaloneBenchmarks("defaultVariant", {
    assignedBenchmarks,
    lookups,
    modelNameCandidates,
    resolveSourceRow: (rowsByModelName, candidateNames = modelNameCandidates) =>
      findDefaultSourceRow(candidateNames, targetReasoningEffort, rowsByModelName),
  });
  const riemannBenchScore = findRiemannBenchScore(
    modelNameCandidates,
    lookups.riemannBench.rowsByModelName,
  );
  if (riemannBenchScore != null) {
    benchmarks.riemann_bench = riemannBenchScore;
  }
  assignValsIndex(
    assignedBenchmarks,
    findDefaultSourceRow(
      modelNameCandidates,
      targetReasoningEffort,
      lookups.valsIndex.rowsByModelName,
    ),
  );

  assignCombinedBenchmarks(
    assignedBenchmarks,
    lookups,
    modelNameCandidates,
    canonicalReasoningEffort(targetReasoningEffort),
  );
  return {
    benchmarks,
    scoringSources,
  };
}

/** Model-level results go to one default variant per model, preferring an Artificial Analysis match and then the highest effort; exact observations already on that row win. */
export function assignBenchmarksToVariants(
  rows: ModelRow[],
  lookups: BenchmarkAssignmentLookups,
): ModelRow[] {
  const defaultVariantByModel = new Map<string, ModelRow>();
  for (const row of rows) {
    const modelKey = canonicalModelKey(row);
    const currentDefaultVariant = defaultVariantByModel.get(modelKey);
    const hasArtificialAnalysisMatch = row.artificial_analysis_id != null;
    const currentHasArtificialAnalysisMatch = currentDefaultVariant?.artificial_analysis_id != null;
    if (
      currentDefaultVariant == null ||
      (hasArtificialAnalysisMatch && !currentHasArtificialAnalysisMatch) ||
      (hasArtificialAnalysisMatch === currentHasArtificialAnalysisMatch &&
        reasoningEffortRank(row.reasoning_effort) >
          reasoningEffortRank(currentDefaultVariant.reasoning_effort))
    ) {
      defaultVariantByModel.set(modelKey, row);
    }
  }

  return rows.map((row) =>
    withoutOtherModelsResults(
      defaultVariantByModel.get(canonicalModelKey(row)) === row
        ? withDefaultVariantBenchmarks(row, lookups)
        : row,
      defaultVariantByModel,
    ),
  );
}

function withDefaultVariantBenchmarks(
  row: ModelRow,
  lookups: BenchmarkAssignmentLookups,
): ModelRow {
  const baseBenchmarks = row.benchmarks ?? {};
  const defaultVariantBenchmarks = buildDefaultVariantBenchmarks(
    rowNameCandidates(row),
    lookups,
    baseBenchmarks,
    row.reasoning_effort,
  );
  const benchmarks = mergeVariantBenchmarkFields(
    baseBenchmarks,
    defaultVariantBenchmarks.benchmarks,
    defaultVariantBenchmarks.scoringSources,
  );
  const scoringSources = mergeVariantBenchmarkFields(
    row.scoring_sources ?? {},
    defaultVariantBenchmarks.scoringSources,
    defaultVariantBenchmarks.scoringSources,
  );
  return {
    ...row,
    source_default: true,
    ...(Object.keys(benchmarks).length === 0 ? {} : { benchmarks }),
    ...(Object.keys(scoringSources).length === 0 ? {} : { scoring_sources: scoringSources }),
  };
}

/** The loose name match ignores labels such as "preview", so a release's result also reaches its preview; it stays with the model it names. */
function withoutOtherModelsResults(
  row: ModelRow,
  variantsByModel: ReadonlyMap<string, ModelRow>,
): ModelRow {
  const ownNames = candidateModelKeys(rowNameCandidates(row));
  const otherModelsKeys = new Set(
    Object.entries(row.scoring_sources ?? {}).flatMap(([key, source]) => {
      const name = asRecord(source).base_model;
      return typeof name === "string" &&
        variantsByModel.has(canonicalModelKey({ name })) &&
        !ownNames.has(normalizeModelToken(name))
        ? [key]
        : [];
    }),
  );
  if (otherModelsKeys.size === 0) return row;
  const withoutThem = (fields: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(fields).filter(([key]) => !otherModelsKeys.has(key)));
  return {
    ...row,
    benchmarks: withoutThem(row.benchmarks ?? {}),
    scoring_sources: withoutThem(row.scoring_sources ?? {}),
  };
}

/** Combining sources replaces the selected multi-source benchmark inputs; raw observations remain in their source stores. */
function assignCombinedBenchmarks(
  assigned: AssignedBenchmarks,
  lookups: BenchmarkAssignmentLookups,
  names: unknown[],
  effort: string | null,
): void {
  if (lookups.combinedBenchmarks == null) return;
  for (const [key, source] of Object.entries(lookups.combinedBenchmarks)) {
    const row = findBenchmarkObservation(names, effort, source.rowsByModelName);
    delete assigned.benchmarks[key];
    delete assigned.scoringSources[key];
    if (row == null || row.reasoning_effort !== effort) continue;
    assigned.benchmarks[key] = row.canonical_value;
    assigned.scoringSources[key] = row;
  }
}
