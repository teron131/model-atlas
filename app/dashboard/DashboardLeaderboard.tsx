"use client";

/** The leaderboard region: derives its rows from the URL state, the global filters, and the table search, shows them as the table or as its bars, and hosts the column tooltip; it is kept apart from the graphs so row-limit, sort, and table-search updates re-render only the leaderboard. */

import { useCallback, useDeferredValue, useEffect, useMemo } from "react";

import type { ModelAtlasColumnTooltips } from "../../src/model-atlas/config/tooltips";
import { canonicalModelKey } from "../../src/model-atlas/identity/normalization";
import type { ModelAtlasPayload } from "../../src/model-atlas/stats/types";
import { LeaderboardCapture } from "./capture/LeaderboardCapture";
import { ResearchRegion } from "./ResearchRegions";
import {
  filterByEfforts,
  filterByGlobalModelFilters,
  type GlobalModelFilters,
  listsEfforts,
  modelSearchDocument,
} from "./shared/model-filters";
import { useFadeOnChange } from "./shared/motion";
import { filterSearchDocuments, hasSearchQuery } from "./shared/search";
import { type SortKey, type TableColumnKey } from "./table/column-registry";
import {
  searchedLabels,
  splitTableSearch,
  type TableColumnPreset,
  tableColumnView,
  visibleSort,
} from "./table/column-views";
import { ColumnTooltip, useColumnTooltip } from "./table/ColumnTooltip";
import { useDisplayLimit } from "./table/DisplayControls";
import { formatRefreshDate } from "./table/format";
import { leaderboardRows } from "./table/leaderboard-rows";
import { LeaderboardBars } from "./table/LeaderboardBars";
import { LeaderboardControls } from "./table/LeaderboardControls";
import { ModelTable } from "./table/ModelTable";
import { sortedRows, toggledSort } from "./table/sort";
import { columnCard, tableColumnTooltip } from "./table/tooltips";
import type { DashboardUrlPatch } from "./url-state";
import { updateDashboardUrl, useUrlState } from "./use-url-state";

const emptyColumnTooltips: ModelAtlasColumnTooltips = {};

export function DashboardLeaderboard({
  payload,
  errorMessage,
  filters,
}: {
  payload: ModelAtlasPayload | null;
  errorMessage: string | null;
  filters: GlobalModelFilters;
}) {
  const [requestedSort, setSortState] = useUrlState("sort");
  const [tableQuery] = useUrlState("table-q");
  const [columnPreset] = useUrlState("view");
  const [showBars, setShowBars] = useUrlState("table-bars");
  const viewRef = useFadeOnChange<HTMLDivElement>(showBars);
  const deferredTableQuery = useDeferredValue(tableQuery);
  const columnTooltips = payload?.metadata.scoring.column_tooltips ?? emptyColumnTooltips;
  const hasTooltip = useCallback(
    (key: TableColumnKey) => tableColumnTooltip(key, columnTooltips) != null,
    [columnTooltips],
  );
  const {
    tooltip,
    show: showTooltip,
    end: endTooltip,
    hold: holdTooltip,
    release: releaseTooltip,
    close: closeTooltip,
  } = useColumnTooltip(hasTooltip);
  const deferredFilters = useDeferredValue(filters);
  const deferredShowVariants = listsEfforts(deferredFilters.efforts);
  const tableRows = useMemo(
    () => leaderboardRows(payload, deferredShowVariants),
    [deferredShowVariants, payload],
  );

  const observedAt = payload?.fetched_at_epoch_seconds ?? null;
  const admittedRows = useMemo(
    () => filterByGlobalModelFilters(tableRows, (row) => row.model, deferredFilters, observedAt),
    [tableRows, deferredFilters, observedAt],
  );
  const rowDocuments = useMemo(
    () => admittedRows.map((row) => modelSearchDocument(row, row.model)),
    [admittedRows],
  );
  // The table search's parts that name columns pick the columns, and the rest narrow the rows the global filters admit.
  const { columnQuery, modelQuery } = useMemo(
    () => splitTableSearch(deferredTableQuery, columnTooltips, rowDocuments),
    [deferredTableQuery, columnTooltips, rowDocuments],
  );
  const filteredRows = useMemo(
    () =>
      hasSearchQuery(modelQuery) ? filterSearchDocuments(modelQuery, rowDocuments) : admittedRows,
    [modelQuery, rowDocuments, admittedRows],
  );
  const {
    searchQuery: columnFilterQuery,
    searchMatchCount: columnSearchMatchCount,
    keys: visibleColumnKeys,
  } = useMemo(
    () => tableColumnView(columnPreset, columnQuery, columnTooltips),
    [columnPreset, columnQuery, columnTooltips],
  );
  const labels = useMemo(() => searchedLabels(columnFilterQuery), [columnFilterQuery]);
  const sortState = useMemo(
    () => visibleSort(requestedSort, columnPreset, columnFilterQuery, visibleColumnKeys),
    [requestedSort, columnPreset, columnFilterQuery, visibleColumnKeys],
  );
  // URL subscriptions update synchronously; defer the row reorder so the chosen header can paint first.
  const deferredSortState = useDeferredValue(sortState);
  // Variant rows keep the listed efforts, while a best-effort row stands for every effort of its model.
  const scopedRows = useMemo(
    () => filterByEfforts(filteredRows, (row) => row.model, deferredFilters.efforts),
    [filteredRows, deferredFilters.efforts],
  );
  const modelCount = useMemo(
    () => new Set(scopedRows.map((row) => canonicalModelKey(row.model))).size,
    [scopedRows],
  );
  const matchingRows = useMemo(
    () =>
      sortedRows(scopedRows, {
        key: "intelligence",
        direction: "descending",
      }),
    [scopedRows],
  );
  const maximumLimit = matchingRows.length;
  const [effectiveLimit, setLimit] = useDisplayLimit(maximumLimit);
  const deferredLimit = useDeferredValue(effectiveLimit);
  const limitedRows = useMemo(
    () => matchingRows.slice(0, deferredLimit),
    [deferredLimit, matchingRows],
  );
  const visibleRows = useMemo(
    () => sortedRows(limitedRows, deferredSortState),
    [limitedRows, deferredSortState],
  );

  const rowKind = deferredShowVariants ? "variants" : "models";
  const tooltipKey = tooltip?.key;
  const activeTooltipContent = useMemo(
    () =>
      tooltipKey == null
        ? undefined
        : columnCard(
            tooltipKey,
            payload,
            visibleRows.map((row) => row.model),
            rowKind,
          ),
    [tooltipKey, visibleRows, payload, rowKind],
  );
  const describeColumn = useCallback(
    (key: TableColumnKey) =>
      columnCard(
        key,
        payload,
        matchingRows.map((row) => row.model),
        rowKind,
      ),
    [payload, matchingRows, rowKind],
  );
  const searchResultLabel =
    [
      hasSearchQuery(columnQuery)
        ? `${columnSearchMatchCount} ${columnSearchMatchCount === 1 ? "column" : "columns"}`
        : null,
      hasSearchQuery(modelQuery) ? `${modelCount} ${modelCount === 1 ? "model" : "models"}` : null,
    ]
      .filter((part) => part != null)
      .join(" · ") || null;
  const emptyMessage = errorMessage ?? "No models";

  useEffect(() => {
    setLimit(scopedRows.length);
  }, [scopedRows.length, setLimit]);

  const handleSort = useCallback(
    (key: SortKey) => {
      closeTooltip();
      setSortState(toggledSort(sortState, key));
    },
    [closeTooltip, sortState, setSortState],
  );

  const changeColumnView = useCallback(
    (patch: Pick<DashboardUrlPatch, "view" | "table-q">) => {
      const preset = patch.view ?? columnPreset;
      const search = splitTableSearch(patch["table-q"] ?? tableQuery, columnTooltips, rowDocuments);
      const { searchQuery: query, keys } = tableColumnView(
        preset,
        search.columnQuery,
        columnTooltips,
      );
      const sort = visibleSort(sortState, preset, query, keys);
      updateDashboardUrl(
        { ...patch, ...(sort.key !== requestedSort.key ? { sort } : {}) },
        patch.view == null,
      );
    },
    [columnPreset, tableQuery, columnTooltips, rowDocuments, sortState, requestedSort],
  );
  // A preset replaces the columns a search picked, so choosing one drops the search's column parts and keeps the parts that narrow the rows.
  const handleColumnPresetChange = useCallback(
    (preset: TableColumnPreset) => {
      const search = splitTableSearch(tableQuery, columnTooltips, rowDocuments);
      changeColumnView({
        view: preset,
        ...(hasSearchQuery(search.columnQuery) ? { "table-q": search.modelQuery.trim() } : {}),
      });
    },
    [changeColumnView, tableQuery, columnTooltips, rowDocuments],
  );
  const handleTableQueryChange = useCallback(
    (query: string) => changeColumnView({ "table-q": query }),
    [changeColumnView],
  );

  return (
    <>
      <ResearchRegion
        id="leaderboard"
        plane="dashboard-deck"
        capture={{
          action: (
            <LeaderboardCapture
              rows={visibleRows}
              rowKind={rowKind}
              sortState={deferredSortState}
            />
          ),
        }}
      >
        <LeaderboardControls
          preset={columnPreset}
          query={tableQuery}
          resultLabel={searchResultLabel}
          searchedLabels={labels}
          isColumnSearch={hasSearchQuery(columnFilterQuery)}
          display={{
            itemKind: rowKind,
            maximum: maximumLimit,
            value: effectiveLimit,
            onValueChange: setLimit,
            showBars,
            onShowBarsChange: setShowBars,
          }}
          onPresetChange={handleColumnPresetChange}
          onQueryChange={handleTableQueryChange}
        />
        <div ref={viewRef}>
          {showBars ? (
            <LeaderboardBars
              rows={matchingRows}
              columnKeys={visibleColumnKeys}
              emptyMessage={emptyMessage}
              describe={describeColumn}
              onTooltip={showTooltip}
              onTooltipEnd={endTooltip}
            />
          ) : (
            <ModelTable
              sortState={sortState}
              fitColumnContent={columnFilterQuery.trim().length > 0}
              visibleColumnKeys={visibleColumnKeys}
              searchedLabels={labels}
              visibleRows={visibleRows}
              emptyMessage={emptyMessage}
              rowsSort={deferredSortState}
              onSort={handleSort}
              onTooltip={showTooltip}
              onTooltipEnd={endTooltip}
            />
          )}
        </div>
        <p className="table-legend">
          {observedAt == null ? null : `Snapshot ${formatRefreshDate(observedAt, "timed")} UTC. `}
          <em>Italic</em>
          {
            " values are estimated by adjusting the model's value at another effort for how other models, its lab, its lab's nearby releases, and its other benchmarks change between efforts, weighted by evidence."
          }
        </p>
      </ResearchRegion>
      {tooltip != null && activeTooltipContent != null && (
        <ColumnTooltip
          content={activeTooltipContent}
          anchor={tooltip.anchor}
          phase={tooltip.phase}
          onMouseEnter={holdTooltip}
          onMouseLeave={releaseTooltip}
        />
      )}
    </>
  );
}
