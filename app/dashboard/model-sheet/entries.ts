/** The sheet's models and the populations they are read against: the opened model and an optional pinned one, each with its leaderboard row, its family's reasoning variants, and those variants' effort curve. */

import { useMemo } from "react";

import {
  canonicalModelKey,
  reasoningEffortRank,
} from "../../../src/model-atlas/identity/normalization";
import { strongestModelVariants } from "../../../src/model-atlas/stats/model-variants";
import type {
  BenchmarkPortfolio,
  ModelAtlasModel,
  ModelAtlasPayload,
} from "../../../src/model-atlas/stats/types";
import {
  automaticResourceKeys,
  type FrontierBenchmarkRow,
  frontierBenchmarkRows,
  performanceComparisonRows,
  referenceFrontierBenchmarkRows,
} from "../graphs/pareto/analysis";
import { commonBenchmarkComparison } from "../graphs/pareto/common-evidence";
import { modelName } from "../shared/model-display";
import { leaderboardRows, type TableRow } from "../table/leaderboard-rows";
import { isModelSheetModel, type ModelSheetSlot } from "./open";

/** One reasoning effort on its family's curve: Intelligence against median-relative cost on the family's shared benchmarks. */
export type EffortPoint = {
  effort: string;
  model: ModelAtlasModel;
  cost: number;
  intelligence: number;
};

/** One model in the sheet, measured against the same population as the leaderboard: collapsed models for a model, every reasoning variant for a variant. */
export type SheetEntry = {
  slot: ModelSheetSlot;
  effort: string | null;
  row: TableRow;
  /** The display population its ranks and frontier position are read against. */
  rows: readonly TableRow[];
  /** Its family's labelled reasoning variants in effort order, each with its own resource ratios. */
  variants: readonly TableRow[];
  /**
   * Its efforts placed as the Pareto chart places variants: every effort's cost comes from the benchmarks all compared efforts share, so a step between efforts compares like with like.
   * A variant's own Cost× also counts scoring's estimates for benchmarks it did not measure, so the two can differ.
   */
  efforts: { points: readonly EffortPoint[]; benchmarkCount: number };
};

type CostEvidence = {
  portfolio: BenchmarkPortfolio;
  referenceRows: FrontierBenchmarkRow[];
  keys: string[];
};

/**
 * Resolve the opened (`model`, `effort`) and pinned (`compare`, `compare-effort`) URL names against the snapshot.
 * A name the snapshot lacks resolves to `null`; the populations are the leaderboard's own row displays and the cost evidence the Pareto chart's own reference rows, each built once per snapshot.
 */
export function useSheetEntries(
  payload: ModelAtlasPayload | null,
  modelKey: string | null,
  effort: string | null,
  compareKey: string | null,
  compareEffort: string | null,
): { opened: SheetEntry | null; pinned: SheetEntry | null } {
  const open = payload != null && modelKey != null;
  const populations = useMemo(() => {
    if (!open) return null;
    const portfolio = payload.metadata.scoring.benchmark_portfolio;
    // The Pareto chart's full-population cost rows set the references and resource keys its effort curves use.
    const referenceRows = referenceFrontierBenchmarkRows(payload.models, portfolio, "cost");
    return {
      collapsed: leaderboardRows(payload, false),
      variants: leaderboardRows(payload, true),
      cost: { portfolio, referenceRows, keys: automaticResourceKeys(referenceRows, "cost") },
    };
  }, [open, payload]);
  return useMemo(() => {
    const entry = (
      slot: ModelSheetSlot,
      key: string | null,
      entryEffort: string | null,
    ): SheetEntry | null => {
      if (populations == null || key == null) return null;
      const rows = entryEffort == null ? populations.collapsed : populations.variants;
      const row = rows.find((candidate) => isModelSheetModel(candidate.model, key, entryEffort));
      if (row == null) return null;
      const family = canonicalModelKey(row.model);
      const variants = populations.variants
        .filter(
          (variant) =>
            variant.model.reasoning_effort != null && canonicalModelKey(variant.model) === family,
        )
        .sort(
          (left, right) =>
            reasoningEffortRank(left.model.reasoning_effort) -
            reasoningEffortRank(right.model.reasoning_effort),
        );
      const efforts = effortCurve(
        variants.map((variant) => variant.model),
        populations.cost,
      );
      return { slot, effort: entryEffort, row, rows, variants, efforts };
    };
    return {
      opened: entry("model", modelKey, effort),
      pinned: entry("compare", compareKey, compareEffort),
    };
  }, [populations, modelKey, effort, compareKey, compareEffort]);
}

/** The effort a sheet model shows: its own, or for a collapsed row the variant whose headline scores and latest change the row carries. */
export function entryEffort(entry: SheetEntry): string | null {
  if (entry.effort != null) return entry.effort;
  const [strongest] = strongestModelVariants(entry.variants.map((variant) => variant.model));
  return strongest?.reasoning_effort ?? null;
}

/** A sheet model's family name, without the effort it shows; the sheet states the effort beside it. */
export function familyName(entry: SheetEntry): string {
  return modelName({ ...entry.row.model, reasoning_effort: null });
}

/** The two compared models' family names, each followed by the view it shows, an effort or `collapsed`, in brackets as a variant's name carries its effort, where both are one family and the name alone would not tell them apart. */
export function comparedNames(entries: readonly [SheetEntry, SheetEntry]): [string, string] {
  const [first, second] = entries.map(familyName) as [string, string];
  if (first !== second) return [first, second];
  const viewed = (entry: SheetEntry) => `${familyName(entry)} (${entry.effort ?? "collapsed"})`;
  return [viewed(entries[0]), viewed(entries[1])];
}

/** Place a family's efforts exactly as the Pareto chart does with variants shown, against Intelligence on its default cost axis. */
function effortCurve(
  models: ModelAtlasModel[],
  { portfolio, referenceRows, keys }: CostEvidence,
): SheetEntry["efforts"] {
  if (models.length < 2) return { points: [], benchmarkCount: 0 };
  const comparison = commonBenchmarkComparison(
    frontierBenchmarkRows(models, portfolio, "cost"),
    referenceRows,
    keys,
    "cost",
  );
  const rows = performanceComparisonRows(models, comparison.rows, "intelligence", "cost");
  const points = rows
    .flatMap((row): EffortPoint[] =>
      row.model.reasoning_effort != null && row.cost != null && row.cost > 0
        ? [
            {
              effort: row.model.reasoning_effort,
              model: row.model,
              cost: row.cost,
              intelligence: row.score,
            },
          ]
        : [],
    )
    .sort((left, right) => reasoningEffortRank(left.effort) - reasoningEffortRank(right.effort));
  return { points, benchmarkCount: rows[0]?.resourceCount ?? 0 };
}
