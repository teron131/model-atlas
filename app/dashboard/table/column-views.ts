/** Table column views own preset membership, canonical order, full-metadata search matching, the labels a search names, and what a search suggests. */

import {
  BENCHMARK_DOMAINS,
  type BenchmarkDomain,
  benchmarkDomainShares,
} from "../../../src/model-atlas/benchmarks/catalog";
import type { ModelAtlasColumnTooltips } from "../../../src/model-atlas/config/tooltips";
import { primaryDomain } from "../../shared/DomainShares";
import { benchmarkLabels } from "../shared/benchmark-display";
import {
  filterSearchDocuments,
  hasSearchQuery,
  normalizeSearchText,
  type SearchDocument,
} from "../shared/search";
import {
  benchmarkMetricColumns,
  dashboardMetricColumns,
  type SortKey,
  type TableColumnKey,
} from "./column-registry";
import { staticSortableColumns } from "./Columns";
import { sorters, type SortState } from "./sort";
import { tableColumnTooltip } from "./tooltips";

// `all` leads the buttons because it is the default view `url-state.ts` falls back to.
export const TABLE_COLUMN_PRESETS = [
  { key: "all", label: "All columns" },
  { key: "scores", label: "Scores" },
  { key: "cost", label: "Cost" },
  { key: "time", label: "Time" },
] as const;

export type TableColumnPreset = (typeof TABLE_COLUMN_PRESETS)[number]["key"];

export const ALWAYS_VISIBLE_TABLE_COLUMN_KEYS = [
  "rank",
  "model",
  "intelligence",
  "agentic",
  "speed",
  "value",
] as const satisfies readonly TableColumnKey[];

const ALL_TABLE_COLUMN_KEYS: readonly TableColumnKey[] = [
  ...staticSortableColumns.map((column) => column.key),
  ...dashboardMetricColumns.map((column) => column.key),
  "evidenceSupport",
  "change",
] satisfies readonly TableColumnKey[];

const optionalColumnKeys = ALL_TABLE_COLUMN_KEYS.filter(
  (key) =>
    key !== "change" &&
    !ALWAYS_VISIBLE_TABLE_COLUMN_KEYS.includes(
      key as (typeof ALWAYS_VISIBLE_TABLE_COLUMN_KEYS)[number],
    ),
);
const metricColumnsByKey = new Map<TableColumnKey, (typeof dashboardMetricColumns)[number]>(
  dashboardMetricColumns.map((column) => [column.key, column]),
);
const staticColumnSearchText = new Map<TableColumnKey, string>(
  staticSortableColumns.map((column) => [column.key, column.searchText]),
);
const scoresPresetKeys = new Set<TableColumnKey>(
  dashboardMetricColumns
    .filter((column) => column.group === "benchmarks" || column.group === "community")
    .map((column) => column.key),
);
const costPresetKeys = new Set<TableColumnKey>([
  "taskCostRatio",
  "totalTokenRatio",
  "blend",
  "inputPrice",
  "cacheReadPrice",
  "outputPrice",
  ...dashboardMetricColumns
    .filter((column) => column.group === "tasks" && column.metric === "cost")
    .map((column) => column.key),
]);
const timePresetKeys = new Set<TableColumnKey>([
  "taskTimeRatio",
  "totalTokenRatio",
  "throughput",
  "latency",
  "e2eLatency",
  ...dashboardMetricColumns
    .filter((column) => column.group === "tasks" && column.metric === "seconds")
    .map((column) => column.key),
]);
const presetColumnKeys: Record<TableColumnPreset, ReadonlySet<TableColumnKey>> = {
  scores: scoresPresetKeys,
  cost: costPresetKeys,
  time: timePresetKeys,
  all: new Set(optionalColumnKeys),
};
const presetDefaultSortKeys: Record<TableColumnPreset, SortKey> = {
  scores: "intelligence",
  cost: "value",
  time: "speed",
  all: "intelligence",
};

/** A label a table search names, with how many benchmark columns carry a share of it. */
export type SearchedLabel = { domain: BenchmarkDomain; name: string; benchmarks: number };

/** What a table search's field offers for the part being typed: a label, or a benchmark by its full name beside its column's short one and under its primary label. */
export type TableSearchSuggestion =
  | ({ kind: "label" } & SearchedLabel)
  | {
      kind: "benchmark";
      key: TableColumnKey;
      name: string;
      column: string;
      domain: BenchmarkDomain | null;
    };

const searchLabels = BENCHMARK_DOMAINS.map(({ key, name }) => {
  const columns = benchmarkMetricColumns
    .filter((column) => benchmarkDomainShares(column.benchmark)?.[key] != null)
    .map((column): TableColumnKey => column.key);
  return { label: { domain: key, name, benchmarks: columns.length }, columns };
});
const searchLabelsByName = new Map(
  searchLabels.map((entry) => [normalizeSearchText(entry.label.name), entry]),
);
const labelSuggestions = searchLabels.map(
  ({ label }): SearchDocument<TableSearchSuggestion> => ({
    value: { kind: "label", ...label },
    primary: [label.name],
  }),
);
const benchmarkSuggestions = benchmarkMetricColumns.map(
  (column): SearchDocument<TableSearchSuggestion> => {
    const name = benchmarkLabels[column.benchmark] ?? column.label;
    return {
      value: {
        kind: "benchmark",
        key: column.key,
        name,
        column: column.label,
        domain: primaryDomain(column.benchmark)?.domain ?? null,
      },
      primary: [name, column.label],
    };
  },
);

// A comma-separated part that is a label's name, in any case, stands for that label; a part that only starts or resembles one is an ordinary search.
function labelPart(part: string) {
  return searchLabelsByName.get(normalizeSearchText(part));
}

/** The labels a column search names, in the catalog's order. */
export function searchedLabels(columnQuery: string): SearchedLabel[] {
  const named = new Set(columnQuery.split(",").map(labelPart));
  return searchLabels.filter((entry) => named.has(entry)).map(({ label }) => label);
}

/** Labels, then benchmarks in the table's order, that the part being typed, the text after the last comma, matches by name; a part that already names a label is offered benchmarks alone. */
export function tableSearchSuggestions(query: string): TableSearchSuggestion[] {
  const part = query.slice(query.lastIndexOf(",") + 1);
  if (!hasSearchQuery(part)) return [];
  return [
    ...(labelPart(part) == null ? filterSearchDocuments(part, labelSuggestions) : []),
    ...filterSearchDocuments(part, benchmarkSuggestions),
  ];
}

/** `query` with the part being typed replaced by `name`, as choosing a suggestion does: ("hle, cod", "Coding") → "hle, Coding". */
export function withSuggestion(query: string, name: string): string {
  const typed = query.lastIndexOf(",") + 1;
  return `${query.slice(0, typed)}${typed > 0 ? " " : ""}${name}`;
}

/**
 * Resolve search feedback and visible columns together, retaining the preset when only model names match.
 * A part that is a label's name picks that label's benchmark columns and nothing else; every other part is matched against each column's names and description.
 */
export function tableColumnView(
  preset: TableColumnPreset,
  query: string,
  columnTooltips: ModelAtlasColumnTooltips,
) {
  const parts = query.split(",");
  const described = parts.filter((part) => labelPart(part) == null).join(",");
  const searchMatches = [
    ...new Set([
      ...parts.flatMap((part) => labelPart(part)?.columns ?? []),
      ...(hasSearchQuery(described)
        ? filterSearchDocuments(
            described,
            ALL_TABLE_COLUMN_KEYS.map((key) => columnSearchDocument(key, columnTooltips)),
          )
        : []),
    ]),
  ];
  const searchMatchCount = searchMatches.length;
  const matchedQuery = searchMatchCount > 0 ? query : "";
  // Reuse the full-column ranking so the visible set and match count cannot promote different fuzzy matches.
  const matchingKeys = searchMatchCount > 0 ? new Set(searchMatches) : presetColumnKeys[preset];
  // Community columns show only while an active ranking supplies their header card.
  const keys: TableColumnKey[] = [
    ...ALWAYS_VISIBLE_TABLE_COLUMN_KEYS,
    ...optionalColumnKeys.filter(
      (key) =>
        matchingKeys.has(key) &&
        (metricColumnsByKey.get(key)?.group !== "community" || columnTooltips[key] != null),
    ),
    "change",
  ];
  return { matchedQuery, searchMatchCount, keys };
}

/**
 * Splits the table search's comma-separated parts between columns and models: a part naming a label or a column picks columns, then one naming a model narrows the rows, then one a column's description matches picks columns.
 * A part that matches nothing narrows the rows, so the table says no model matches.
 */
export function splitTableSearch(
  query: string,
  columnTooltips: ModelAtlasColumnTooltips,
  rows: readonly SearchDocument<unknown>[],
): { columnQuery: string; modelQuery: string } {
  const columns = ALL_TABLE_COLUMN_KEYS.map((key) => columnSearchDocument(key, columnTooltips));
  const named = columns.map(({ value, primary }) => ({ value, primary }));
  const finds = (part: string, documents: readonly SearchDocument<unknown>[]) =>
    filterSearchDocuments(part, documents).length > 0;
  const columnParts: string[] = [];
  const modelParts: string[] = [];
  for (const part of query.split(",")) {
    if (!part.trim()) continue;
    const column =
      labelPart(part) != null || finds(part, named) || (!finds(part, rows) && finds(part, columns));
    (column ? columnParts : modelParts).push(part);
  }
  return { columnQuery: columnParts.join(","), modelQuery: modelParts.join(",") };
}

/** The sort a view shows: the requested one while its column is visible, otherwise the view's default column in that column's own direction. */
export function visibleSort(
  requested: SortState,
  preset: TableColumnPreset,
  query: string,
  visibleColumnKeys: readonly TableColumnKey[],
): SortState {
  if (visibleColumnKeys.includes(requested.key)) return requested;
  const key = tableColumnSortKey(preset, query, visibleColumnKeys);
  return { key, direction: sorters[key].direction };
}

/** A search has no default column of its own, so it falls to the first sortable visible column. */
function tableColumnSortKey(
  preset: TableColumnPreset,
  query: string,
  visibleColumnKeys: readonly TableColumnKey[],
): SortKey {
  const preferredKey = hasSearchQuery(query) ? null : presetDefaultSortKeys[preset];
  if (preferredKey != null && visibleColumnKeys.includes(preferredKey)) {
    return preferredKey;
  }
  return (
    visibleColumnKeys.find(
      (key): key is SortKey =>
        key !== "rank" && key !== "model" && key !== "evidenceSupport" && key !== "change",
    ) ?? "rank"
  );
}

function columnSearchDocument(
  key: TableColumnKey,
  columnTooltips: ModelAtlasColumnTooltips,
): SearchDocument<TableColumnKey> {
  const column = metricColumnsByKey.get(key);
  const tooltip = tableColumnTooltip(key, columnTooltips);
  return {
    value: key,
    primary: [
      key,
      staticColumnSearchText.get(key),
      column?.label,
      column?.group === "benchmarks" ? benchmarkLabels[column.benchmark] : undefined,
      column?.group === "tasks" ? benchmarkLabels[column.source] : undefined,
      column?.group === "tasks" ? column.metric.replaceAll("_", " ") : undefined,
    ],
    context: tooltip,
  };
}
