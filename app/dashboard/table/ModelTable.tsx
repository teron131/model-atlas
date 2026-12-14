/** Leaderboard table with sticky headers, pinned columns, and mirrored horizontal scroll, navigated by a group rail above its headers; only rows near the viewport draw their full cells. */

import { type CSSProperties, memo, type ReactNode, useMemo } from "react";

import { benchmarkDomainShares } from "../../../src/model-atlas/benchmarks/catalog";
import { canonicalModelKey } from "../../../src/model-atlas/identity/normalization";
import {
  modelVariantKey,
  strongestModelVariants,
} from "../../../src/model-atlas/stats/model-variants";
import { DomainChip } from "../../shared/DomainShares";
import { useMediaQuery } from "../../shared/use-media-query";
import { type ModelSheetModel, rowShowsModelSheet } from "../model-sheet/open";
import { useDragPan } from "../shared/use-drag-pan";
import { useUrlState } from "../use-url-state";
import {
  type DashboardMetricColumn,
  dashboardMetricColumns,
  type SortKey,
  type TableColumnKey,
  tableColumnRuleKeys,
  tableColumnRuns,
} from "./column-registry";
import type { SearchedLabel } from "./column-views";
import { scoreMetricColumns, staticSortableColumns } from "./Columns";
import type { HeaderTooltipHandler } from "./ColumnTooltip";
import { type TableRow } from "./leaderboard-rows";
import { EmptyStateRow, type KeptForComparison, LoadingRows, ModelRow } from "./Rows";
import { type SortState } from "./sort";
import { TableScrollRail } from "./TableScrollRail";
import { useDetailedRowRange, useTableViewport } from "./viewport";

const TABLE_SCROLL_REGION_ID = "model-table-scroll-region";
const SCORE_KEYS = new Set<TableColumnKey>(scoreMetricColumns.map((column) => column.key));
// Phones gather the four scores under each model's name, at the stylesheet's 760px phone boundary.
const SCORE_STRIP_MEDIA_QUERY = "(max-width: 760px)";

type SortControls = {
  sortState: SortState;
  onSort: (key: SortKey) => void;
  onTooltip: HeaderTooltipHandler<TableColumnKey>;
  onTooltipEnd: () => void;
};

type ModelTableProps = SortControls & {
  fitColumnContent: boolean;
  visibleColumnKeys: readonly TableColumnKey[];
  /** The labels the table search names: a benchmark's header leads with the chip of each one it carries a share of. */
  searchedLabels: readonly SearchedLabel[];
  visibleRows: TableRow[];
  emptyMessage: string;
  isLoading: boolean;
  isSorting: boolean;
};

export const ModelTable = memo(function ModelTable({
  sortState,
  fitColumnContent,
  visibleColumnKeys,
  searchedLabels,
  visibleRows,
  emptyMessage,
  isLoading,
  isSorting,
  onSort,
  onTooltip,
  onTooltipEnd,
}: ModelTableProps) {
  const scoreStrip = useMediaQuery(SCORE_STRIP_MEDIA_QUERY);
  const columnKeys = useMemo(
    () =>
      scoreStrip ? visibleColumnKeys.filter((key) => !SCORE_KEYS.has(key)) : visibleColumnKeys,
    [scoreStrip, visibleColumnKeys],
  );
  const visibleColumnKeySet = useMemo(() => new Set(columnKeys), [columnKeys]);
  const [sheetModel] = useUrlState("model");
  const [sheetEffort] = useUrlState("effort");
  // A model pinned for comparison keeps its row marked while other rows open beside it, and while a click elsewhere has hidden the sheet.
  const [pinnedModel] = useUrlState("compare");
  const [pinnedEffort] = useUrlState("compare-effort");
  const sheet = { sheetModel, sheetEffort, pinnedModel, pinnedEffort };
  const ruledColumnKeySet = useMemo(() => tableColumnRuleKeys(columnKeys), [columnKeys]);
  const {
    tableScrollRef,
    headerScrollRef,
    tableRef,
    rowHeight,
    columnWidths,
    columnWidthsHeld,
    pinnedColumnsEnabled,
    handleScroll,
    scrollTableTo,
  } = useTableViewport({
    columnKeys,
    rows: visibleRows,
    onTooltipEnd,
  });
  const runs = useMemo(() => {
    const groups = tableColumnRuns(columnKeys);
    // When the model column scrolls away it takes the phone's score strip with it.
    if (scoreStrip && !pinnedColumnsEnabled) {
      groups.unshift({ group: "scores", first: columnKeys.indexOf("model"), benchmarks: 0 });
    }
    return groups;
  }, [columnKeys, scoreStrip, pinnedColumnsEnabled]);
  // A mouse pans the columns from any cell or header, as the rail does from its track.
  const pan = useDragPan({
    accepts: () => {
      const view = tableScrollRef.current!;
      return view.scrollWidth > view.clientWidth;
    },
    scrollLeft: () => tableScrollRef.current!.scrollLeft,
    scrollTo: scrollTableTo,
  });
  const isStickyHeaderReady = columnWidths.length === columnKeys.length;
  const detailedRows = useDetailedRowRange(tableScrollRef, rowHeight);
  const rowKeys = useMemo(() => stableModelRowKeys(visibleRows), [visibleRows]);
  const stickyHeaderWidth = columnWidths.reduce((sum, width) => sum + width, 0);
  const stickyHeaderWidthStyle = `${stickyHeaderWidth}px`;
  const stickyHeaderTableStyle =
    isStickyHeaderReady && stickyHeaderWidth > 0
      ? ({
          width: stickyHeaderWidthStyle,
          minWidth: stickyHeaderWidthStyle,
          maxWidth: stickyHeaderWidthStyle,
        } as CSSProperties)
      : undefined;
  const tableShellStyle = {
    "--rank-column-width": columnWidths[0] == null ? undefined : `${columnWidths[0]}px`,
    "--table-body-height":
      rowHeight == null ? undefined : `calc(${rowHeight}px * var(--table-visible-rows))`,
  } as CSSProperties;

  const header = (
    <thead>
      <TableHeaderRow
        sortState={sortState}
        onSort={onSort}
        onTooltip={onTooltip}
        onTooltipEnd={onTooltipEnd}
        visibleColumnKeySet={visibleColumnKeySet}
        ruledColumnKeySet={ruledColumnKeySet}
        scoreStrip={scoreStrip}
        searchedLabels={searchedLabels}
      />
    </thead>
  );
  const columns = <ColumnGroup widths={columnWidths} columnKeys={columnKeys} />;

  return (
    <div
      className="table-shell"
      data-fit-column-content={fitColumnContent}
      data-pinned-columns={pinnedColumnsEnabled}
      data-sticky-head-ready={isStickyHeaderReady}
      data-score-strip={scoreStrip}
      style={tableShellStyle}
    >
      <TableScrollRail
        regionId={TABLE_SCROLL_REGION_ID}
        tableScrollRef={tableScrollRef}
        tableRef={tableRef}
        onScrollTo={scrollTableTo}
        runs={isStickyHeaderReady ? runs : []}
        columnWidths={columnWidths}
        pinnedWidth={pinnedColumnsEnabled ? (columnWidths[0] ?? 0) + (columnWidths[1] ?? 0) : 0}
      />
      <div className="table-sticky-head" ref={headerScrollRef} onScroll={handleScroll} {...pan}>
        <table className="sticky-header-table" style={stickyHeaderTableStyle}>
          {columns}
          {header}
        </table>
      </div>
      <div
        id={TABLE_SCROLL_REGION_ID}
        className="table-wrap"
        aria-busy={isLoading || isSorting}
        ref={tableScrollRef}
        onScroll={handleScroll}
        {...pan}
      >
        <table ref={tableRef}>
          {columnWidthsHeld && isStickyHeaderReady ? columns : null}
          {header}
          <tbody>
            {isLoading ? (
              <LoadingRows columnKeys={columnKeys} ruledColumnKeySet={ruledColumnKeySet} />
            ) : (
              <>
                {visibleRows.map((rowData, index) => (
                  <ModelRow
                    key={rowKeys[index] ?? `${rowData.originalIndex}`}
                    rowData={rowData}
                    visibleColumnKeySet={visibleColumnKeySet}
                    ruledColumnKeySet={ruledColumnKeySet}
                    scoreStrip={scoreStrip}
                    detailed={index >= detailedRows.start && index < detailedRows.end}
                    {...rowSheetState(rowData.model, sheet)}
                  />
                ))}
                {visibleRows.length === 0 && (
                  <EmptyStateRow message={emptyMessage} columnCount={columnKeys.length} />
                )}
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
});

/** A row's marks from the sheet's URL: lit while it is the open model or the one kept for comparison, and as the kept one whether it still waits for a partner, which it does until a different model's sheet is open. */
function rowSheetState(
  model: ModelSheetModel,
  sheet: {
    sheetModel: string | null;
    sheetEffort: string | null;
    pinnedModel: string | null;
    pinnedEffort: string | null;
  },
): { sheetOpen: boolean; kept: KeptForComparison | undefined } {
  const opened =
    sheet.sheetModel != null && rowShowsModelSheet(model, sheet.sheetModel, sheet.sheetEffort);
  const pinned =
    sheet.pinnedModel != null && rowShowsModelSheet(model, sheet.pinnedModel, sheet.pinnedEffort);
  return {
    sheetOpen: opened || pinned,
    kept: !pinned ? undefined : sheet.sheetModel == null || opened ? "waiting" : "compared",
  };
}

/** Keep each model's representative row mounted when expanded effort rows appear. */
function stableModelRowKeys(rows: readonly TableRow[]): string[] {
  const representatives = new Set(strongestModelVariants(rows.map((row) => row.model)));
  return rows.map((row) =>
    representatives.has(row.model) ? canonicalModelKey(row.model) : modelVariantKey(row.model),
  );
}

function ColumnGroup({
  widths,
  columnKeys,
}: {
  widths: number[];
  columnKeys: readonly TableColumnKey[];
}) {
  if (widths.length === 0) {
    return null;
  }
  return (
    <colgroup>
      {columnKeys.map((key, columnIndex) => {
        const width = widths[columnIndex];
        return width == null ? null : <col key={key} style={{ width }} />;
      })}
    </colgroup>
  );
}

/** Memoized so the body's scroll-driven row range does not re-render either header copy. */
const TableHeaderRow = memo(function TableHeaderRow({
  sortState,
  onSort,
  onTooltip,
  onTooltipEnd,
  visibleColumnKeySet,
  ruledColumnKeySet,
  scoreStrip,
  searchedLabels,
}: SortControls &
  Pick<ModelTableProps, "searchedLabels"> & {
    visibleColumnKeySet: ReadonlySet<TableColumnKey>;
    ruledColumnKeySet: ReadonlySet<TableColumnKey>;
    scoreStrip: boolean;
  }) {
  const controls = { sortState, onSort, onTooltip, onTooltipEnd };
  const detailHeader = (key: "evidenceSupport" | "change", label: string, className: string) =>
    visibleColumnKeySet.has(key) ? (
      <th className={className} data-column-key={key} scope="col">
        <button
          className="header-button"
          type="button"
          onMouseEnter={(event) => onTooltip(event, key)}
          onFocus={(event) => onTooltip(event, key)}
          onMouseLeave={onTooltipEnd}
          onBlur={onTooltipEnd}
        >
          {label}
        </button>
      </th>
    ) : null;
  return (
    <tr>
      {staticSortableColumns
        .filter((column) => visibleColumnKeySet.has(column.key))
        .map((column) => (
          <SortableHeader
            key={column.key}
            label={column.label}
            keyName={column.key}
            className={[
              column.className,
              ruledColumnKeySet.has(column.key) ? "column-group-end" : undefined,
            ]
              .filter(Boolean)
              .join(" ")}
            {...controls}
          >
            {scoreStrip && column.key === "model" ? <ScoreSortStrip {...controls} /> : null}
          </SortableHeader>
        ))}
      {dashboardMetricColumns
        .filter((column) => visibleColumnKeySet.has(column.key))
        .map((column) => (
          <SortableHeader
            key={column.key}
            label={
              <>
                {searchedChips(column, searchedLabels)}
                {column.label}
              </>
            }
            keyName={column.key}
            className={[
              column.key === "modalities" ? "modality-cell" : undefined,
              ruledColumnKeySet.has(column.key) ? "column-group-end" : undefined,
            ]
              .filter(Boolean)
              .join(" ")}
            {...controls}
          />
        ))}
      {detailHeader("evidenceSupport", "Evidence", "evidence-support-cell")}
      {detailHeader("change", "Change", "change-cell")}
    </tr>
  );
});

function searchedChips(column: DashboardMetricColumn, labels: readonly SearchedLabel[]) {
  if (column.group !== "benchmarks") return null;
  const shares = benchmarkDomainShares(column.benchmark);
  return labels
    .filter(({ domain }) => shares?.[domain] != null)
    .map(({ domain }) => <DomainChip key={domain} domain={domain} />);
}

/** `children` follow the sort button inside the header cell. */
function SortableHeader({
  label,
  keyName,
  className,
  sortState,
  onSort,
  onTooltip,
  onTooltipEnd,
  children,
}: SortControls & {
  label: ReactNode;
  keyName: SortKey;
  className?: string;
  children?: ReactNode;
}) {
  const sortDirection = sortState.key === keyName ? sortState.direction : "none";
  return (
    <th className={className} aria-sort={sortDirection} data-column-key={keyName}>
      <button
        className="header-button sort-button"
        data-sort-state={sortDirection}
        type="button"
        onClick={() => onSort(keyName)}
        onMouseEnter={(event) => onTooltip(event, keyName)}
        onFocus={(event) => onTooltip(event, keyName)}
        onMouseLeave={onTooltipEnd}
        onBlur={onTooltipEnd}
      >
        {label}
        <span className="sort-indicator" />
      </button>
      {children}
    </th>
  );
}

/** The phone header sorts the scores under each name. Only a mouse opens the tooltip because its layer would catch the next tap. */
function ScoreSortStrip({ sortState, onSort, onTooltip, onTooltipEnd }: SortControls) {
  return (
    <span className="score-strip score-strip-head" role="group" aria-label="Sort by score">
      {scoreMetricColumns.map((column) => {
        const direction = sortState.key === column.key ? sortState.direction : "none";
        return (
          <button
            key={column.key}
            type="button"
            className="header-button sort-button score-strip-sort"
            aria-label={`Sort by ${column.name}`}
            aria-pressed={direction !== "none"}
            data-sort-state={direction}
            onClick={() => onSort(column.key)}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") onTooltip(event, column.key);
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") onTooltipEnd();
            }}
          >
            {column.label}
            <span className="sort-indicator" />
          </button>
        );
      })}
    </span>
  );
}
