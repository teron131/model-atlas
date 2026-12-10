/** The dashboard's URL contract: every control's state under its own name, validated so an absent or malformed value keeps its default, and the address that state is shown at, a section's path carrying that section's controls under short names beside the page-wide ones. */

import { BENCHMARK_COLUMNS } from "../../src/model-atlas/benchmarks/catalog";
import {
  FRONTIER_AXIS_KEYS,
  type FrontierBenchmarkAxisKey,
  PERFORMANCE_METRICS,
  type PerformanceMetric,
} from "./graphs/pareto/analysis";
import {
  isStackedRegion,
  REGION_CHARTS,
  type RegionChartKey,
  RESEARCH_REGION_IDS,
  type ResearchRegionId,
  type StackedRegionId,
} from "./research-index";
import {
  type CostFilter,
  costFilterOptions,
  DEFAULT_MODEL_RANK_FILTER,
  DEFAULT_RECENCY_FILTER,
  type EffortFilter,
  type GlobalModelFilters,
  type ModelRankFilter,
  modelRankFilterOptions,
  type RecencyFilter,
  recencyFilterOptions,
} from "./shared/model-filters";
import { TABLE_COLUMN_GROUP_LABELS, type TableColumnRun } from "./table/column-registry";
import { TABLE_COLUMN_PRESETS, type TableColumnPreset } from "./table/column-views";
import { sorters, type SortState } from "./table/sort";

const EFFORT_MEASURES = ["intelligence", "agentic", "cost", "time", "tokens"] as const;
const COMPARE_ARRANGEMENTS = ["table", "lead", "label"] as const;
// The sections whose chart has find pills, each kept as "<section>-find" and named `find` on the section's address: `/duels?find=gemini-3.7-flash` holds the Duels find pill kept as "duels-find".
const FIND_SECTIONS = [
  "leaderboard",
  "spectra",
  "duels",
  "pareto",
  "effort",
  "timeline",
] as const satisfies readonly DashboardSection[];
type FindSection = (typeof FIND_SECTIONS)[number];

export type DashboardUrlState = {
  view: TableColumnPreset;
  sort: SortState;
  q: string;
  provider: string[];
  "max-cost": CostFilter;
  rank: ModelRankFilter;
  days: RecencyFilter;
  efforts: EffortFilter;
  "table-q": string;
  /** Draws the leaderboard's columns as bar panels in place of the table. */
  "table-bars": boolean;
  /** The models the bars show, each as a link names it, `claude-opus-5.5`: their automatic lineup when `null`, every model when "all". */
  "table-models": string[] | "all" | null;
  /** The column group the bars show, the first one the visible columns hold when `null`. */
  "table-group": TableColumnRun["group"] | null;
  "timeline-period": "all" | "year";
  "timeline-provider": string[] | null;
  performance: PerformanceMetric;
  benchmark: string[] | null;
  axes: FrontierBenchmarkAxisKey;
  /** The model sheet's model, by short id, `claude-opus-5.5`; with `effort`, one reasoning variant, otherwise the collapsed model. */
  model: string | null;
  effort: string | null;
  /** A model pinned beside the sheet's model for comparison, named the same way as `model` and `effort`. */
  compare: string | null;
  "compare-effort": string | null;
  /** How a comparison arranges its benchmarks: as the table groups them, by each model's leads, or by label. */
  "compare-by": (typeof COMPARE_ARRANGEMENTS)[number];
  "effort-measure": (typeof EFFORT_MEASURES)[number];
} & {
  /** A chart's find pills, each a model's short id where the pill names one model, otherwise as typed. */
  [Section in FindSection as `${Section}-find`]: string[];
} & {
  /** The chart each stacked region shows; an address carries it as its path, never as a key. */
  [Region in StackedRegionId as `${Region}-chart`]: RegionChartKey<Region>;
};

export type DashboardUrlKey = keyof DashboardUrlState;
export type DashboardUrlPatch = Partial<DashboardUrlState>;

/** Where a link opens: a region, or a stacked region's chart, named by its path, `/duels`; the page's top has none. */
export type DashboardSection = ResearchRegionId | RegionChartKey<StackedRegionId>;

/** Every control's value under its own name, and the section the address shows. */
export type DashboardState = { params: URLSearchParams; section: DashboardSection | null };

const STACKED_REGIONS = RESEARCH_REGION_IDS.filter(isStackedRegion);
const SECTION_REGIONS = new Map<DashboardSection, ResearchRegionId>([
  ...RESEARCH_REGION_IDS.map((id) => [id, id] as const),
  ...STACKED_REGIONS.flatMap((region) =>
    REGION_CHARTS[region].map((chart) => [chart.key, region] as const),
  ),
]);
// Each section's own controls under the short names its address uses, besides the find pills of `FIND_SECTIONS`.
const SECTION_KEYS: Record<DashboardSection, Readonly<Record<string, DashboardUrlKey>>> = {
  leaderboard: {
    view: "view",
    sort: "sort",
    search: "table-q",
    bars: "table-bars",
    models: "table-models",
    group: "table-group",
  },
  spectra: {},
  duels: {},
  pareto: { performance: "performance", benchmark: "benchmark", axes: "axes" },
  effort: { measure: "effort-measure" },
  timeline: { period: "timeline-period", lab: "timeline-provider" },
};
// Controls that act across the page keep their names on every address.
const PAGE_KEYS = [
  "q",
  "provider",
  "max-cost",
  "rank",
  "days",
  "efforts",
  "model",
  "effort",
  "compare",
  "compare-effort",
  "compare-by",
] as const satisfies readonly DashboardUrlKey[];
// Controls holding several values, which an address joins with commas, `find=gemini-4-argon,muse-wonder-full`; none of their values can hold a comma, which a find field takes as the end of a pill, while the free-text searches can and stay whole.
const LIST_KEYS = new Set<DashboardUrlKey>([
  "provider",
  "timeline-provider",
  "efforts",
  "benchmark",
  "table-models",
  ...FIND_SECTIONS.map((section) => `${section}-find` as const),
]);
// The bars' own controls, which the address carries only while the bars show: the table has no use for them, though the state keeps them for the bars' return.
const BARS_KEYS = new Set<DashboardUrlKey>(["table-models", "table-group", "leaderboard-find"]);
const COLUMN_GROUPS = Object.keys(TABLE_COLUMN_GROUP_LABELS) as TableColumnRun["group"][];
const KEY_SECTIONS = new Map<DashboardUrlKey, DashboardSection>(
  [...SECTION_REGIONS.keys()].flatMap((section) =>
    sectionNames(section).map(([, key]) => [key, section] as const),
  ),
);
// The keys holding the chart each stacked region shows.
const CHART_KEYS = new Set<DashboardUrlKey>(
  STACKED_REGIONS.map((region) => `${region}-chart` as const),
);
const dashboardKeys = new Set<DashboardUrlKey>([
  ...PAGE_KEYS,
  ...KEY_SECTIONS.keys(),
  ...CHART_KEYS,
]);
// Every name an address gives a control, which it never keeps as someone else's parameter.
const DASHBOARD_NAMES = new Set<string>([
  ...PAGE_KEYS,
  ...[...SECTION_REGIONS.keys()].flatMap((section) => sectionNames(section).map(([name]) => name)),
]);
const benchmarkKeys = new Set(Object.keys(BENCHMARK_COLUMNS));
const tableColumnPresetKeys = TABLE_COLUMN_PRESETS.map((preset) => preset.key);
const PROVIDER_ID_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;
const EFFORT_PATTERN = /^[a-z]+$/;

// How a control's values decode, `values` holding every value a URL gives its key, none when the key is absent; `write` encodes a value only where `defaultWrite` does not, an empty list leaving the key absent.
type UrlCodec<T> = { read(values: string[]): T; write?(value: T): string[] };

const textCodec: UrlCodec<string> = { read: ([value]) => value ?? "" };
// A flag is on when its name stands in the address at all, written bare: `?bars`.
const flagCodec: UrlCodec<boolean> = {
  read: ([value]) => value != null,
  write: (value) => (value ? [""] : []),
};
const modelCodec: UrlCodec<string | null> = { read: ([value]) => value?.trim() || null };
const effortCodec: UrlCodec<string | null> = {
  read: ([value]) => (value != null && EFFORT_PATTERN.test(value) ? value : null),
};
const findCodec: UrlCodec<string[]> = {
  read: (values) => [...new Set(values.map((item) => item.trim()))].filter(Boolean),
};
const CODECS: { [K in DashboardUrlKey]: UrlCodec<DashboardUrlState[K]> } = {
  view: { read: ([value]) => choice(value, tableColumnPresetKeys, "all") },
  sort: {
    // "<key>.<asc|desc>", splitting at the last dot: "intelligence.asc" → key "intelligence", direction "asc".
    read: ([value]) => {
      const match = /^(.*)\.(asc|desc)$/.exec(value ?? "");
      return match?.[1] && Object.hasOwn(sorters, match[1])
        ? {
            key: match[1] as SortState["key"],
            direction: match[2] === "asc" ? "ascending" : "descending",
          }
        : { key: "intelligence", direction: "descending" };
    },
    write: ({ key, direction }) => [`${key}.${direction === "ascending" ? "asc" : "desc"}`],
  },
  q: textCodec,
  provider: {
    read: (values) => [...new Set(values.filter((item) => PROVIDER_ID_PATTERN.test(item)))],
  },
  "max-cost": { read: ([value]) => numericChoice(value, costFilterOptions, "all") },
  rank: {
    read: ([value]) => numericChoice(value, modelRankFilterOptions, DEFAULT_MODEL_RANK_FILTER),
  },
  days: { read: ([value]) => numericChoice(value, recencyFilterOptions, DEFAULT_RECENCY_FILTER) },
  // The best effort per model, the default, leaves the key absent and is read from an absent value, "best", or one naming no effort; every effort is written "all".
  efforts: {
    read: (values) => {
      if (values.includes("all")) return "all";
      const efforts = [
        ...new Set(values.filter((item) => item !== "best" && EFFORT_PATTERN.test(item))),
      ];
      return efforts.length > 0 ? efforts : "best";
    },
    write: (value) => (value === "best" ? [] : value === "all" ? ["all"] : value),
  },
  "table-q": textCodec,
  "table-bars": flagCodec,
  "table-group": {
    read: ([value]) => COLUMN_GROUPS.find((group) => group === value) ?? null,
  },
  // The lineup, `null`, leaves the key absent and is read from an absent or empty value; every model is written "all" and no model "none".
  "table-models": {
    read: (values) => {
      const ids = [...new Set(values.map((item) => item.trim()))].filter(Boolean);
      return ids.includes("all") ? "all" : ids.includes("none") ? [] : ids.length > 0 ? ids : null;
    },
    write: (value) =>
      value == null ? [] : value === "all" ? ["all"] : value.length === 0 ? ["none"] : value,
  },
  "timeline-period": { read: ([value]) => choice(value, ["all", "year"], "all") },
  "timeline-provider": {
    read: (values) =>
      values.length > 0
        ? [...new Set(values.filter((item) => PROVIDER_ID_PATTERN.test(item)))]
        : null,
  },
  performance: { read: ([value]) => choice(value, PERFORMANCE_METRICS, "intelligence") },
  // Every benchmark, `null`, is written "all" and also read from an absent or unknown value; no benchmark, `[]`, is written "none".
  benchmark: {
    read: (values) => {
      const valid = [...new Set(values.filter((item) => benchmarkKeys.has(item)))];
      return values.includes("none") ? [] : valid.length > 0 ? valid : null;
    },
    write: (value) => (value == null ? ["all"] : value.length === 0 ? ["none"] : value),
  },
  axes: { read: ([value]) => choice(value, FRONTIER_AXIS_KEYS, "cost") },
  model: modelCodec,
  effort: effortCodec,
  compare: modelCodec,
  "compare-effort": effortCodec,
  "compare-by": { read: ([value]) => choice(value, COMPARE_ARRANGEMENTS, "table") },
  "effort-measure": { read: ([value]) => choice(value, EFFORT_MEASURES, "cost") },
  "leaderboard-find": findCodec,
  "spectra-find": findCodec,
  "duels-find": findCodec,
  "pareto-find": findCodec,
  "effort-find": findCodec,
  "timeline-find": findCodec,
  "leaderboard-chart": chartCodec(REGION_CHARTS.leaderboard),
  "pareto-chart": chartCodec(REGION_CHARTS.pareto),
};

/** Decode one control independently so absent or malformed values retain the owning UI default. */
export function readUrlValue<K extends DashboardUrlKey>(
  params: URLSearchParams,
  key: K,
): DashboardUrlState[K] {
  return CODECS[key].read(params.getAll(key));
}

/** The dashboard-wide model filters a URL selects, each absent or malformed field at its default. */
export function readGlobalModelFilters(params: URLSearchParams): GlobalModelFilters {
  return {
    q: readUrlValue(params, "q"),
    provider: readUrlValue(params, "provider"),
    "max-cost": readUrlValue(params, "max-cost"),
    rank: readUrlValue(params, "rank"),
    days: readUrlValue(params, "days"),
    efforts: readUrlValue(params, "efforts"),
  };
}

/** The URL fields that select `filters`, as an address holds them, which `readGlobalModelFilters` reads back; a saved profile is checked by that round trip. */
export function globalModelFilterParams(filters: GlobalModelFilters): URLSearchParams {
  const params = new URLSearchParams();
  writeUrlValue(params, "q", filters.q);
  writeUrlValue(params, "provider", filters.provider);
  writeUrlValue(params, "max-cost", filters["max-cost"]);
  writeUrlValue(params, "rank", filters.rank);
  writeUrlValue(params, "days", filters.days);
  writeUrlValue(params, "efforts", filters.efforts);
  return params;
}

/** The global model filters of a URL that selects none: every model released in the default recency window. */
export const DEFAULT_GLOBAL_MODEL_FILTERS = readGlobalModelFilters(new URLSearchParams());

/** `state` with `patch` applied and defaults dropped, its section moved to the one that owns a patched control: a chart choice to the chart, and a section's control to its section; a page-wide control leaves it. */
export function patchDashboardState(
  state: DashboardState,
  patch: DashboardUrlPatch,
): DashboardState {
  const params = new URLSearchParams(state.params);
  const keys = Object.keys(patch) as DashboardUrlKey[];
  for (const key of keys) writeUrlValue(params, key, patch[key]);
  const defaults = new URLSearchParams();
  for (const key of dashboardKeys) {
    if (!params.has(key)) continue;
    if (JSON.stringify(readUrlValue(params, key)) === JSON.stringify(readUrlValue(defaults, key)))
      params.delete(key);
  }
  const moved = keys
    .map((key) => (isChartKey(key) ? patch[key] : KEY_SECTIONS.get(key)))
    .find((section) => section != null);
  return { params, section: moved ?? state.section };
}

/** A link's state: its path's section and that section's controls, and the page-wide controls; a stacked chart's path also shows that chart in its region. */
export function readDashboardUrl(url: URL): DashboardState {
  const path = url.pathname.slice(1);
  const section = isDashboardSection(path) ? path : null;
  const params = new URLSearchParams();
  for (const [name, key] of addressNames(section)) {
    const value = url.searchParams.get(name);
    if (value == null) continue;
    for (const item of LIST_KEYS.has(key) ? value.split(",") : [value]) params.append(key, item);
  }
  if (section != null) {
    const region = sectionRegion(section);
    if (isStackedRegion(region)) params.set(`${region}-chart`, section);
  }
  return patchDashboardState({ params, section }, {});
}

/** The address `state` is shown at from `base`: its section's path, that section's controls under their short names, the page-wide controls, then `base`'s parameters the dashboard does not own; other sections' controls stay off it, so a link carries only what it points at. */
export function dashboardUrl({ params, section }: DashboardState, base: URL): URL {
  const url = new URL(section == null ? "/" : `/${section}`, base);
  const search = new URLSearchParams();
  const barsShown = readUrlValue(params, "table-bars");
  for (const [name, key] of addressNames(section)) {
    if (BARS_KEYS.has(key) && !barsShown) continue;
    const values = params.getAll(key);
    if (LIST_KEYS.has(key) && values.length > 0) search.append(name, values.join(","));
    else for (const value of values) search.append(name, value);
  }
  for (const [name, value] of base.searchParams) {
    if (!DASHBOARD_NAMES.has(name)) search.append(name, value);
  }
  url.search = readableSearch(search);
  return url;
}

export function isDashboardSection(value: string): value is DashboardSection {
  return SECTION_REGIONS.has(value as DashboardSection);
}

/** The region a section lies in: a stacked chart's region, or the region itself. */
export function sectionRegion(section: DashboardSection): ResearchRegionId {
  return SECTION_REGIONS.get(section)!;
}

/** The state a history entry saved, which holds every section's controls where its address holds one section's; `null` for an entry the dashboard did not write. */
export function savedDashboardState(entry: unknown): DashboardState | null {
  if (typeof entry !== "object" || entry == null || !("dashboard" in entry)) return null;
  const saved = entry.dashboard;
  if (typeof saved !== "object" || saved == null || !("search" in saved) || !("section" in saved))
    return null;
  const { search, section } = saved;
  if (typeof search !== "string") return null;
  if (section !== null && (typeof section !== "string" || !isDashboardSection(section)))
    return null;
  return { params: new URLSearchParams(search), section };
}

export function dashboardHistoryEntry({ params, section }: DashboardState) {
  return { search: params.toString(), section };
}

/** A model's name in a link, its published id without the lab, which no two labs' models share: "google/gemini-3.7-flash" → "gemini-3.7-flash". */
export function modelLinkId(id: string): string {
  return id.slice(id.indexOf("/") + 1);
}

/** A model as a link names it: by its link id, or by name for a model without an id. */
export function modelLinkName(model: { id: string | null; name: string | null }): string | null {
  return model.id == null ? model.name : modelLinkId(model.id);
}

// A section's own names, each with the control it holds, a find section's `find` last.
function sectionNames(section: DashboardSection): [string, DashboardUrlKey][] {
  const names: [string, DashboardUrlKey][] = Object.entries(SECTION_KEYS[section]);
  const find = FIND_SECTIONS.find((candidate) => candidate === section);
  if (find != null) names.push(["find", `${find}-find` as const]);
  return names;
}

// The names an address at `section` carries, each with the control it holds: the section's own first, then the page-wide ones.
function addressNames(section: DashboardSection | null): [string, DashboardUrlKey][] {
  return [
    ...(section == null ? [] : sectionNames(section)),
    ...PAGE_KEYS.map((key): [string, DashboardUrlKey] => [key, key]),
  ];
}

// Ids, names, and lists keep their slashes, colons, brackets, and commas, which a query value may carry as they are, and a name with an empty value stands bare, since only a separator's `=` meets a following `&` or the end once values are encoded: "bars=&find=google%2Fgemini-4-argon%2Cmuse-wonder-full" → "bars&find=google/gemini-4-argon,muse-wonder-full".
function readableSearch(params: URLSearchParams): string {
  const search = params
    .toString()
    .replace(/%2F|%3A|%28|%29|%2C/g, (escaped) => decodeURIComponent(escaped))
    .replace(/=(?=&|$)/g, "");
  return search === "" ? "" : `?${search}`;
}

// A key patched to `undefined` is only removed.
function writeUrlValue<K extends DashboardUrlKey>(
  params: URLSearchParams,
  key: K,
  value: DashboardUrlState[K] | undefined,
) {
  params.delete(key);
  if (value === undefined) return;
  const codec = CODECS[key];
  const values = codec.write ? codec.write(value) : defaultWrite(value);
  for (const item of values) params.append(key, item);
}

// A list one value per item, an empty list as one empty value so it stays apart from an absent one; a flag as "true" or "false"; `null` as no value.
function defaultWrite(value: DashboardUrlState[DashboardUrlKey]): string[] {
  if (Array.isArray(value)) return value.length === 0 ? [""] : value;
  if (typeof value === "boolean") return [String(value)];
  return value == null ? [] : [String(value)];
}

function isChartKey(key: DashboardUrlKey): key is `${StackedRegionId}-chart` {
  return CHART_KEYS.has(key);
}

// A stacked region's shown chart, its first chart unless the value names another.
function chartCodec<K extends string>(charts: readonly [{ key: K }, ...{ key: K }[]]): UrlCodec<K> {
  const keys = charts.map((chart) => chart.key);
  return { read: ([value]) => choice(value, keys, charts[0].key) };
}

function choice<T extends string>(value: string | undefined, values: readonly T[], fallback: T): T {
  return values.includes(value as T) ? (value as T) : fallback;
}

function numericChoice<T extends number | "all">(
  value: string | undefined,
  values: readonly T[],
  fallback: T,
): T {
  if (value == null || value.trim() === "") return fallback;
  const parsed = value === "all" ? "all" : Number(value);
  return values.includes(parsed as T) ? (parsed as T) : fallback;
}
