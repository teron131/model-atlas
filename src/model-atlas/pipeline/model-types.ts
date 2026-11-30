/** Shared model and scoring contracts used by derivation and the public stats surface. */

import type { BenchmarkObservationRow } from "../benchmarks/observation";
import type { BenchmarkKey, BenchmarkResourceKey } from "../benchmarks/registry";
import type { CommunityIndexKey, CommunityIndexPlace } from "../community/catalog";
import type { NumberOrNull } from "../math-utils";
import type { JsonObject } from "../runtime";
import type { AgentsLastExamModelScoreRow } from "../sources/agents-last-exam/leaderboard";
import type { AleBenchModelScoreRow } from "../sources/ale-bench/leaderboard";
import type { ArenaAgentModelScoreRow } from "../sources/arena/agent";
import type { ArtificialAnalysisBenchmarkResourceRow } from "../sources/artificial-analysis/benchmark-resources";
import type { FrontierCodeModelEffortRow } from "../sources/frontier-code/leaderboard";
import type { TerminalBenchModelHarnessRow } from "../sources/terminal-bench/leaderboard";
import type { VendingBench2ModelScoreRow } from "../sources/vending-bench-2/leaderboard";

export type ModelAtlasModalities = {
  input?: string[];
  output?: string[];
};

export type ModelAtlasCostBreakdown = {
  input?: NumberOrNull;
  output?: NumberOrNull;
  cache_read?: NumberOrNull;
  cache_write?: NumberOrNull;
};

export type ModelAtlasCostTier = ModelAtlasCostBreakdown & {
  tier?: {
    type?: string;
    size?: NumberOrNull;
  };
};

export type ModelAtlasCost =
  | (ModelAtlasCostBreakdown & {
      /** The listed price most of the tokens OpenRouter's routes served pay, a token-weighted median; catalog or Artificial Analysis prices where no route served tokens. */
      weighted_input?: NumberOrNull;
      weighted_output?: NumberOrNull;
      /** The cache-read price the blend uses, so a route that lists none counts at a tenth of its input price. */
      weighted_cache_read?: NumberOrNull;
      /** The blend at the middle of the agent workload range; the range's ends follow. */
      blended_price?: NumberOrNull;
      blended_price_long_sessions?: NumberOrNull;
      blended_price_short_tasks?: NumberOrNull;
      context_over_200k?: ModelAtlasCostBreakdown;
      tiers?: ModelAtlasCostTier[];
    })
  | null;

export type ModelAtlasContextWindow = {
  context?: NumberOrNull;
  input?: NumberOrNull;
  output?: NumberOrNull;
} | null;

export type ModelAtlasSpeed = {
  throughput_tokens_per_second_median: NumberOrNull;
  latency_seconds_median: NumberOrNull;
  e2e_latency_seconds_median: NumberOrNull;
};

export type ModelAtlasBenchmarkValues = {
  [key: string]: NumberOrNull | undefined;
};

export type ModelAtlasIntelligence = ModelAtlasBenchmarkValues & {
  intelligence_index?: NumberOrNull;
  omniscience_index?: NumberOrNull;
  omniscience_accuracy?: NumberOrNull;
};

export type ModelAtlasTaskMetricValues = {
  quality?: NumberOrNull;
  cost?: NumberOrNull;
  observed_cost?: NumberOrNull;
  seconds?: NumberOrNull;
  tokens?: NumberOrNull;
  input_tokens?: NumberOrNull;
  output_tokens?: NumberOrNull;
  observed_at?: string | null;
  cost_price_ratio?: NumberOrNull;
};

/** A per-task amount scoring estimated because the variant did not measure it, and the share of full weight it counts at. */
export type ModelAtlasTaskEstimate = { amount: number; evidence_factor: number };

export type ModelAtlasTaskEstimateMetric = "cost" | "seconds" | "tokens" | "output_tokens";

/** By benchmark key; an index's amount sits under the index key. Seconds may rest on runtime derived from output tokens at another effort. */
export type ModelAtlasTaskEstimates = Record<
  string,
  Partial<Record<ModelAtlasTaskEstimateMetric, ModelAtlasTaskEstimate>>
>;

export type ModelAtlasTaskMetrics =
  | (Record<string, ModelAtlasTaskMetricValues | null | undefined> &
      Partial<Record<BenchmarkResourceKey, ModelAtlasTaskMetricValues | null>> & {
        artificial_analysis?: ModelAtlasTaskMetricValues | null;
      })
  | null;

export type ModelAtlasBenchmarks = ModelAtlasBenchmarkValues &
  Partial<Record<BenchmarkKey, NumberOrNull>>;

type ScoringSourceRow =
  | JsonObject
  | ArtificialAnalysisBenchmarkResourceRow
  | ArenaAgentModelScoreRow
  | AgentsLastExamModelScoreRow
  | AleBenchModelScoreRow
  | BenchmarkObservationRow
  | FrontierCodeModelEffortRow
  | TerminalBenchModelHarnessRow
  | VendingBench2ModelScoreRow;

export type ModelAtlasScoringSources =
  | (Record<string, ScoringSourceRow | null | undefined> & {
      arena_agent?: ArenaAgentModelScoreRow | null;
      agents_last_exam?: AgentsLastExamModelScoreRow | null;
      analyst_agent?: ArtificialAnalysisBenchmarkResourceRow | null;
      apex_agents?: BenchmarkObservationRow | null;
      automation_bench?: BenchmarkObservationRow | null;
      frontier_code?: FrontierCodeModelEffortRow | null;
      terminal_bench?: TerminalBenchModelHarnessRow | null;
      vending_bench_2?: VendingBench2ModelScoreRow | null;
    })
  | null;

/** A catalog model between source matching and candidate projection; its evidence objects keep source values for scoring to coerce. */
export type ModelRow = {
  id: string | null;
  name?: string | null;
  provider_id?: string | null;
  openrouter_id?: string | null;
  artificial_analysis_id?: string | null;
  artificial_analysis_slug?: string | null;
  /** Artificial Analysis's name for a catalog-matched model, which other sources often use instead of the catalog's `name`; null on an unmatched row, which already goes by it, and when a different model goes by it. */
  artificial_analysis_alias?: string | null;
  /** Set on the one variant per base model that receives results reported for the model as a whole. */
  source_default?: boolean;
  reasoning_effort?: string | null;
  family?: string | null;
  logo?: string | null;
  release_date?: string | null;
  reasoning?: boolean | null;
  open_weights?: boolean | null;
  modalities?: JsonObject;
  cost?: JsonObject;
  limit?: JsonObject;
  artificial_analysis_cost?: JsonObject;
  median_output_tokens_per_second?: number;
  median_time_to_first_token_seconds?: number;
  median_end_to_end_response_time_seconds?: number;
  benchmarks?: JsonObject;
  intelligence?: JsonObject;
  intelligence_index_cost?: JsonObject;
  scoring_sources?: JsonObject;
  /** Marks a version-replacement row with the undated Artificial Analysis source id it resolved from; the previous published model is looked up under that id first. */
  version_replacement_source_id?: string;
};

export type ModelAtlasCandidateComponentScores = {
  intelligence_score: NumberOrNull;
  agentic_score: NumberOrNull;
};

/** Benchmark-derived quality scores, before community indexes move the published Intelligence. */
export type ModelAtlasComponentScores = {
  intelligence_score: number;
  agentic_score: number;
};

export type ModelAtlasEvidenceSupport = {
  intelligence: NumberOrNull;
  agentic: NumberOrNull;
  speed: NumberOrNull;
  value: NumberOrNull;
};

export type ModelAtlasCandidateScores = {
  intelligence_score: NumberOrNull;
  agentic_score: NumberOrNull;
  speed_score: NumberOrNull;
  value_score: NumberOrNull;
};

export type ModelAtlasScores = {
  intelligence_score: number;
  agentic_score: number;
  speed_score: NumberOrNull;
  value_score: NumberOrNull;
};

export type ModelAtlasScoreKey = "intelligence" | "agentic" | "speed" | "value";

export type ModelAtlasScoreChangeCause = {
  kind: "model" | "evidence" | "coverage" | "methodology" | "relative";
  label: string;
};

export type ModelAtlasBenchmarkRankDriver = {
  benchmark_key: string;
  label: string;
  benchmark_rank: number;
  benchmark_model_count: number;
  rank_correlation: number;
};

/** One score's material move in an update; ranks are among models present in both updates, except a new entrant's, which is its rank in the whole field. */
export type ModelAtlasScoreMove = {
  dimension: ModelAtlasScoreKey;
  score_before: number | null;
  score_after: number;
  score_delta: number | null;
  rank_before: number | null;
  rank_after: number | null;
  confidence_before: number | null;
  confidence_after: number | null;
};

/**
 * One input of a model variant's scores that changed in an update.
 * `result` is a benchmark result in that benchmark's own unit; `task_cost`, `task_time`, and `task_tokens` are a benchmark's per-task USD, seconds, and tokens; `provider_price` is the blended USD per million tokens; `provider_speed` is output tokens per second; `provider_latency` is seconds.
 * `before` is null for a newly added input and `after` is null for a removed one.
 */
export type ModelAtlasInputChange = {
  kind:
    | "result"
    | "task_cost"
    | "task_time"
    | "task_tokens"
    | "provider_price"
    | "provider_speed"
    | "provider_latency";
  key: string;
  label: string;
  /** The scores that counted a result's or token amount's benchmark; null for the other kinds, whose kind alone names their score. */
  scores: ModelAtlasScoreKey[] | null;
  /** The benchmark's published versions on each side of a result, null unless they differ. */
  versions: { before: string; after: string } | null;
  before: number | null;
  after: number | null;
};

/** A benchmark whose weight in one score changed with the scoring method: its allocation for Intelligence and Agentic, 1 for the Speed and Value it supplies resources to, and null where it doesn't count. */
export type ModelAtlasScoringChange = {
  dimension: ModelAtlasScoreKey;
  key: string;
  label: string;
  before: number | null;
  after: number | null;
};

/** One update that materially moved a model variant: its headline score move with that score's causes, plus every score it moved and the inputs behind them. */
export type ModelAtlasScoreChange = ModelAtlasScoreMove & {
  refresh_id: number;
  causes: ModelAtlasScoreChangeCause[];
  rank_drivers: ModelAtlasBenchmarkRankDriver[];
  /** "model" for a model new to Atlas, "variant" for a new effort of a known model, null for a continuing variant or an update recorded before entries were tracked. */
  entry: "model" | "variant" | null;
  methodology_changed: boolean;
  /** Every benchmark whose weight changed, empty when the method changed only in other settings; null when the earlier refresh's weights can't be read. */
  scoring_changes: ModelAtlasScoringChange[] | null;
  /** Every material score move of the update, headline first. */
  scores: ModelAtlasScoreMove[];
  /** Empty when none of the variant's own inputs changed, so other models' results moved its relative scores; null for updates recorded before inputs were tracked. */
  inputs: ModelAtlasInputChange[] | null;
};

/** An update's headline move, as the leaderboard's strip of recent changes draws it. */
export type ModelAtlasChangeMark = {
  refresh_id: number;
  dimension: ModelAtlasScoreKey;
  score_delta: number | null;
};

/** A model variant's updates in the change-history window, oldest first. */
export type ModelAtlasVariantChanges = {
  model_id: string;
  reasoning_effort: string | null;
  updates: ModelAtlasScoreChange[];
};

type ModelFields = {
  id: string | null;
  name: string | null;
  provider: string | null;
  logo: string;
  reasoning: boolean | null;
  reasoning_effort: string | null;
  release_date: string | null;
  modalities: ModelAtlasModalities | null;
  open_weights: boolean | null;
  cost: ModelAtlasCost;
  context_window: ModelAtlasContextWindow;
  speed: ModelAtlasSpeed;
  intelligence: ModelAtlasIntelligence | null;
  task_metrics: ModelAtlasTaskMetrics;
  /** Absent when scoring estimated nothing for the variant, and on snapshots published before estimates were kept. */
  estimated_task_metrics?: ModelAtlasTaskEstimates;
  benchmarks: ModelAtlasBenchmarks | null;
  /** Results scoring estimated from the variant's other efforts, in each benchmark's own units, kept only where held-out estimates miss little; absent when there are none, and on snapshots published before estimates were kept. */
  estimated_benchmarks?: Record<string, number>;
  benchmark_dates: Record<string, string> | null;
  confidence: ModelAtlasEvidenceSupport;
  latest_change?: ModelAtlasScoreChange | null;
  /** Headline moves of the variant's most recent updates in the change-history window, oldest first. */
  recent_changes?: ModelAtlasChangeMark[];
  community_indexes?: Partial<Record<CommunityIndexKey, CommunityIndexPlace>>;
};

export type ModelAtlasCandidate = ModelFields & {
  /** Carried from the model row; absent on every other variant of the base model. */
  source_default?: boolean;
  scoring_sources?: ModelAtlasScoringSources;
  component_scores: ModelAtlasCandidateComponentScores | null;
  scores: null;
};

export type ModelAtlasScoredCandidate = ModelFields & {
  source_default?: boolean;
  scoring_sources?: ModelAtlasScoringSources;
  component_scores: ModelAtlasCandidateComponentScores | null;
  scores: ModelAtlasCandidateScores;
};

export type ModelAtlasModel = ModelFields & {
  component_scores: ModelAtlasComponentScores;
  scores: ModelAtlasScores;
};
