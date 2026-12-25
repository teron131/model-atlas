/** Dashboard-wide model filters (search, provider, cost, release recency, a limit to the strongest by Intelligence, and the reasoning efforts every view lists), their option lists and defaults, and the provider and effort choices the filter offers with the models each would admit. */

import {
  canonicalModelKey,
  canonicalReasoningEffort,
  reasoningEffortRank,
} from "../../../src/model-atlas/identity/normalization";
import { providerIdentityKey } from "../../../src/model-atlas/identity/provider";
import { finiteNumber } from "../../../src/model-atlas/math-utils";
import { modelsForVariantDisplay } from "../../../src/model-atlas/stats/model-variants";
import { modelDisplayExclusion } from "../../../src/model-atlas/stats/model-visibility";
import type { ModelAtlasModel } from "../../../src/model-atlas/stats/types";
import { modelCount, modelDisplayName, modelName, shortLabel } from "./model-display";
import { providerDisplayName } from "./provider-theme";
import { filterSearchDocuments, type SearchDocument } from "./search";

const MILLISECONDS_PER_DAY = 86_400_000;
const PROVIDER_FILTER_LIMIT = 14;
const PROVIDER_ORDER_TOP_SCORE_COUNT = 3;

// Each filter's steps run from its strictest limit to none, the order the filter menu lays them along a track; every step admits a usefully larger share of today's models.
export const modelRankFilterOptions = [10, 20, 30, 50, 70, "all"] as const;
export const recencyFilterOptions = [30, 60, 90, 180, 365, "all"] as const;
export const costFilterOptions: readonly CostFilter[] = [0.02, 0.05, 0.1, 0.25, 0.5, 1, "all"];

export type ModelRankFilter = (typeof modelRankFilterOptions)[number];
export type RecencyFilter = (typeof recencyFilterOptions)[number];
export type CostFilter = "all" | number;
/** Which reasoning efforts every view lists: "best", one entry per model, its strongest effort standing for the rest; "all", one per effort; or one per effort among those listed, named as `variantEffort` names them, never none. */
export type EffortFilter = "best" | "all" | string[];
export type ProviderOption = {
  slug: string;
  label: string;
};

/** Dashboard-wide model filters, keyed by their URL fields. Every view reads the models they admit, and saved profiles store them. */
export type GlobalModelFilters = {
  q: string;
  provider: string[];
  "max-cost": CostFilter;
  rank: ModelRankFilter;
  days: RecencyFilter;
  efforts: EffortFilter;
};

/** What the effort filter calls a variant without an effort label, the model's only configuration; "default" would read as the effort choice's default, Best effort. */
export const UNSPECIFIED_EFFORT = "unspecified";

export const DEFAULT_MODEL_RANK_FILTER: ModelRankFilter = "all";
// Older models are mostly superseded and crowd the sky and charts, while a 90-day window would also drop models still among the leaders.
export const DEFAULT_RECENCY_FILTER: RecencyFilter = 180;

/**
 * Apply the global filters in one order for every view: reasoning effort, then search, then provider and cost, then release recency, then the rank limit, which keeps the strongest of what the others admit.
 * A row that stands for every effort of its model carries no effort to match, so a caller holding such rows passes "best" for `efforts` whatever the reader chose.
 * Search relevance is relative to its candidates, so searching first keeps narrower provider or cost filters from promoting weak matches.
 * Release recency is measured from `observedAtEpochSeconds`, the payload's fetch time; without it no model counts as recent.
 */
export function filterByGlobalModelFilters<T>(
  items: readonly T[],
  getModel: (item: T) => ModelAtlasModel,
  filters: GlobalModelFilters,
  observedAtEpochSeconds: number | null,
): T[] {
  const providerKeys = filters.provider.length === 0 ? null : new Set(filters.provider);
  const listed = filterByEfforts(items, getModel, filters.efforts);
  const controlled = filterByModelQuery(listed, getModel, filters.q).filter((item) =>
    modelMatchesControls(getModel(item), filters["max-cost"], providerKeys),
  );
  const recent = filterByReleaseRecency(controlled, getModel, filters.days, observedAtEpochSeconds);
  return filterByIntelligenceRank(recent, getModel, filters.rank);
}

/**
 * The filters that each exclude `model` on its own, named as a sentence names them: "provider", "cost", or "release recency".
 * The rank limit is never among them, since it keeps the strongest of whatever the others admit.
 */
export function hidingFilters(
  model: ModelAtlasModel,
  filters: GlobalModelFilters,
  observedAtEpochSeconds: number | null,
): string[] {
  return [
    filters.provider.length > 0 && !filters.provider.includes(providerIdentityKey(model.provider))
      ? "provider"
      : null,
    isWithinCost(model, filters["max-cost"]) ? null : "cost",
    filters.days === "all" || isReleasedWithinDays(model, observedAtEpochSeconds, filters.days)
      ? null
      : "release recency",
  ].filter((name) => name != null);
}

function filterByModelQuery<T>(
  items: readonly T[],
  getModel: (item: T) => ModelAtlasModel,
  filterQuery: string,
): T[] {
  return filterSearchDocuments(
    filterQuery,
    items.map((item) => modelSearchDocument(item, getModel(item))),
  );
}

/** The providers the filter offers: those with the most model families, ordered by the mean Intelligence score of each one's top families. */
export function providerOptions(models: ModelAtlasModel[]): ProviderOption[] {
  type ProviderOptionDraft = ProviderOption & {
    modelKeys: Set<string>;
    bestScoreByModel: Map<string, number>;
  };

  const optionsBySlug = new Map<string, ProviderOptionDraft>();
  for (const model of models) {
    if (modelDisplayExclusion(model) != null) continue;
    const slug = providerIdentityKey(model.provider);
    const option = optionsBySlug.get(slug) ?? {
      slug,
      label: providerDisplayName(model),
      modelKeys: new Set(),
      bestScoreByModel: new Map(),
    };
    const modelKey = canonicalModelKey(model);
    option.modelKeys.add(modelKey);
    option.bestScoreByModel.set(
      modelKey,
      Math.max(
        option.bestScoreByModel.get(modelKey) ?? Number.NEGATIVE_INFINITY,
        model.scores.intelligence_score,
      ),
    );
    optionsBySlug.set(slug, option);
  }
  const providerShortlist = [...optionsBySlug.values()]
    .sort(
      (left, right) =>
        right.modelKeys.size - left.modelKeys.size || left.label.localeCompare(right.label),
    )
    .slice(0, PROVIDER_FILTER_LIMIT);

  return providerShortlist
    .map((option) => ({
      ...option,
      orderScore: meanTopProviderScore([...option.bestScoreByModel.values()]),
    }))
    .sort(
      (left, right) =>
        right.orderScore - left.orderScore ||
        right.modelKeys.size - left.modelKeys.size ||
        left.label.localeCompare(right.label),
    )
    .map((option) => ({ slug: option.slug, label: option.label }));
}

/** How many model families the filters admit, including variants that lack plot coordinates. */
export function matchingModelCount(
  models: readonly ModelAtlasModel[],
  filters: GlobalModelFilters,
  observedAtEpochSeconds: number | null,
): number {
  return modelCount(
    filterByGlobalModelFilters(
      modelsForVariantDisplay(models, true),
      (model) => model,
      filters,
      observedAtEpochSeconds,
    ),
  );
}

/**
 * How many model families of each provider, keyed by provider slug, the search, cost, release recency, and effort filters admit.
 * The provider choice and the rank limit are left out: the counts guide the one, and the other caps the combined list rather than any provider's share of it.
 */
export function providerModelCounts(
  models: readonly ModelAtlasModel[],
  filters: GlobalModelFilters,
  observedAtEpochSeconds: number | null,
): Map<string, number> {
  const families = new Map<string, Set<string>>();
  const admitted = filterByGlobalModelFilters(
    modelsForVariantDisplay(models, true),
    (model) => model,
    { ...filters, provider: [], rank: "all" },
    observedAtEpochSeconds,
  );
  for (const model of admitted) {
    const slug = providerIdentityKey(model.provider);
    const keys = families.get(slug) ?? new Set<string>();
    keys.add(canonicalModelKey(model));
    families.set(slug, keys);
  }
  return new Map([...families].map(([slug, keys]) => [slug, keys.size]));
}

/** A variant's effort as the effort filter names it: its canonical effort, or `UNSPECIFIED_EFFORT` where it has none. */
function variantEffort(effort: string | null): string {
  return canonicalReasoningEffort(effort) ?? UNSPECIFIED_EFFORT;
}

/** Every effort among the snapshot's shown variants, `UNSPECIFIED_EFFORT` first and then the strongest first, which the effort filter offers. */
export function effortOptions(models: readonly ModelAtlasModel[]): string[] {
  const efforts = new Set(
    models
      .filter((model) => modelDisplayExclusion(model) == null)
      .map((model) => variantEffort(model.reasoning_effort)),
  );
  return [...efforts].sort(
    (left, right) =>
      Number(right === UNSPECIFIED_EFFORT) - Number(left === UNSPECIFIED_EFFORT) ||
      reasoningEffortRank(right) - reasoningEffortRank(left) ||
      left.localeCompare(right),
  );
}

/**
 * How many variants at each effort, keyed as `variantEffort` names it, the search, provider, cost, and release recency filters admit.
 * The effort choice and the rank limit are left out, as `providerModelCounts` leaves out the provider choice.
 */
export function effortVariantCounts(
  models: readonly ModelAtlasModel[],
  filters: GlobalModelFilters,
  observedAtEpochSeconds: number | null,
): Map<string, number> {
  const counts = new Map<string, number>();
  const admitted = filterByGlobalModelFilters(
    modelsForVariantDisplay(models, true),
    (model) => model,
    { ...filters, rank: "all", efforts: "all" },
    observedAtEpochSeconds,
  );
  for (const model of admitted) {
    const effort = variantEffort(model.reasoning_effort);
    counts.set(effort, (counts.get(effort) ?? 0) + 1);
  }
  return counts;
}

/** Whether `efforts` lists each effort as its own entry rather than one per model. */
export function listsEfforts(efforts: EffortFilter): boolean {
  return efforts !== "best";
}

/** The reasoning variants among `items` at a listed effort; every item under "best" or "all", since a best-effort row stands for every effort and "all" keeps each. */
function filterByEfforts<T>(
  items: readonly T[],
  getModel: (item: T) => ModelAtlasModel,
  efforts: EffortFilter,
): readonly T[] {
  if (!Array.isArray(efforts)) return items;
  const chosen = new Set(efforts);
  return items.filter((item) => chosen.has(variantEffort(getModel(item).reasoning_effort)));
}

/** Retain canonical model families released within the selected UTC-day window. */
function filterByReleaseRecency<T>(
  items: T[],
  getModel: (item: T) => ModelAtlasModel,
  recency: RecencyFilter,
  observedAtEpochSeconds: number | null,
) {
  if (recency === "all") {
    return items;
  }
  const selectedModels = new Set(
    items
      .filter((item) => isReleasedWithinDays(getModel(item), observedAtEpochSeconds, recency))
      .map((item) => canonicalModelKey(getModel(item))),
  );
  return items.filter((item) => selectedModels.has(canonicalModelKey(getModel(item))));
}

/** Keep the families with the `rankFilter` highest Intelligence scores among `items`, each family at its strongest item and ties at the cutoff kept, retaining every item of a kept family. */
function filterByIntelligenceRank<T>(
  items: T[],
  getModel: (item: T) => ModelAtlasModel,
  rankFilter: ModelRankFilter,
) {
  if (rankFilter === "all") {
    return items;
  }
  const bestScoreByModel = new Map<string, number>();
  for (const item of items) {
    const model = getModel(item);
    const modelKey = canonicalModelKey(model);
    bestScoreByModel.set(
      modelKey,
      Math.max(
        bestScoreByModel.get(modelKey) ?? Number.NEGATIVE_INFINITY,
        model.scores.intelligence_score,
      ),
    );
  }
  const rankedModels = [...bestScoreByModel].sort((left, right) => right[1] - left[1]);
  const rankCutoffScore = rankedModels[Math.min(rankFilter, rankedModels.length) - 1]?.[1];
  const selectedModels = new Set(
    rankedModels
      .filter(([, score]) => rankCutoffScore != null && score >= rankCutoffScore)
      .map(([modelKey]) => modelKey),
  );
  return items.filter((item) => {
    const model = getModel(item);
    return selectedModels.has(canonicalModelKey(model));
  });
}

function isReleasedWithinDays(
  model: ModelAtlasModel,
  observedAtEpochSeconds: number | null,
  maxAgeDays: number,
): boolean {
  if (model.release_date == null || observedAtEpochSeconds == null) {
    return false;
  }
  const releaseDay = model.release_date.slice(0, 10);
  const observedDay = new Date(observedAtEpochSeconds * 1_000).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(releaseDay)) {
    return false;
  }
  const releaseTimestamp = Date.parse(`${releaseDay}T00:00:00Z`);
  const observedTimestamp = Date.parse(`${observedDay}T00:00:00Z`);
  if (!Number.isFinite(releaseTimestamp) || !Number.isFinite(observedTimestamp)) {
    return false;
  }
  const ageDays = (observedTimestamp - releaseTimestamp) / MILLISECONDS_PER_DAY;
  return ageDays >= 0 && ageDays < maxAgeDays;
}

function modelMatchesControls(
  model: ModelAtlasModel,
  maxCost: CostFilter,
  providerKeys: ReadonlySet<string> | null,
) {
  return (
    (providerKeys == null || providerKeys.has(providerIdentityKey(model.provider))) &&
    isWithinCost(model, maxCost)
  );
}

function isWithinCost(model: ModelAtlasModel, maxCost: CostFilter) {
  if (maxCost === "all") {
    return true;
  }
  const blendedPrice = finiteNumber(model.cost?.blended_price);
  return blendedPrice != null && blendedPrice <= maxCost;
}

function meanTopProviderScore(scores: number[]) {
  const topScores = [...scores]
    .sort((left, right) => right - left)
    .slice(0, PROVIDER_ORDER_TOP_SCORE_COUNT);
  return topScores.length > 0
    ? topScores.reduce((total, score) => total + score, 0) / topScores.length
    : Number.NEGATIVE_INFINITY;
}

const searchFields = new WeakMap<
  ModelAtlasModel,
  Pick<SearchDocument<unknown>, "primary" | "context">
>();

/** A model's search fields are built once per model object, so every filter pass and keystroke searches the same prepared text. */
export function modelSearchDocument<T>(value: T, model: ModelAtlasModel): SearchDocument<T> {
  let fields = searchFields.get(model);
  if (fields == null) {
    fields = {
      primary: [
        modelDisplayName(model),
        modelName(model),
        shortLabel(model),
        model.id,
        model.provider,
        providerDisplayName(model),
      ],
      context: [
        model.reasoning === true ? "reasoning" : undefined,
        model.open_weights === true ? "open weights" : undefined,
        model.release_date,
        model.modalities?.input?.map((modality) => `${modality} input`),
        model.modalities?.output?.map((modality) => `${modality} output`),
      ],
    };
    searchFields.set(model, fields);
  }
  return { value, ...fields };
}
