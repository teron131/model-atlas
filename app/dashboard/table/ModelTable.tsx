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
import { canHover, type HeaderTooltipEnd, type HeaderTooltipHandler } from "./ColumnTooltip";
import { type TableRow } from "./leaderboard-rows";
import { LeaderboardEdge } from "./LeaderboardEdge";
import { EmptyStateRow, type KeptForComparison, ModelRow } from "./Rows";
import { type SortState } from "./sort";
import { TableScrollRail } from "./TableScrollRail";
import { useDetailedRowRange, useRowGlide, useTableViewport } from "./viewport";

const TABLE_SCROLL_REGION_ID = "model-table-scroll-region";

type SortControls = {
  sortState: SortState;
  onSort: (key: SortKey) => void;
  onTooltip: HeaderTooltipHandler<TableColumnKey>;
  onTooltipEnd: HeaderTooltipEnd;
};

type ModelTableProps = SortControls & {
  fitColumnContent: boolean;
  visibleColumnKeys: readonly TableColumnKey[];
  /** The labels the table search names: a benchmark's header leads with the chip of each one it carries a share of. */
  searchedLabels: readonly SearchedLabel[];
  visibleRows: TableRow[];
  /** The order `visibleRows` are in, which trails `sortState` while a new one is prepared. */
  rowsSort: SortState;
  emptyMessage: string;
};

export const ModelTable = memo(function ModelTable({
  sortState,
  fitColumnContent,
  visibleColumnKeys: columnKeys,
  searchedLabels,
  visibleRows,
  rowsSort,
  emptyMessage,
  onSort,
  onTooltip,
  onTooltipEnd,
}: ModelTableProps) {
  const compact = useMediaQuery("(max-width: 760px)");
  const visibleColumnKeySet = useMemo(() => new Set(columnKeys), [columnKeys]);
  const [sheetModel] = useUrlState("model");
  const [sheetEffort] = useUrlState("effort");
  // A model pinned for comparison keeps its row marked while other rows open beside it, and while a click elsewhere has hidden the sheet.
  const [pinnedModel] = useUrlState("compare");
  const [pinnedEffort] = useUrlState("compare-effort");
  const sheet = { sheetModel, sheetEffort, pinnedModel, pinnedEffort };
  const ruledColumnKeySet = useMemo(() => tableColumnRuleKeys(columnKeys), [columnKeys]);
  const viewport = useTableViewport({
    columnKeys,
    rows: visibleRows,
    onTooltipEnd,
  });
  const {
    tableScrollRef,
    headerScrollRef,
    tableRef,
    rowHeight,
    columnWidths,
    columnWidthsHeld,
    pinnedColumnsEnabled: pinByWidth,
    handleScroll,
    scrollTableTo,
  } = viewport;
  const pinnedColumnsEnabled = compact || pinByWidth;
  const runs = useMemo(() => tableColumnRuns(columnKeys), [columnKeys]);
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
  useRowGlide(viewport, rowKeys, rowsSort);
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
        compact={compact}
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
        aria-busy={rowsSort !== sortState}
        ref={tableScrollRef}
        onScroll={handleScroll}
        {...pan}
      >
        <table ref={tableRef}>
          {columnWidthsHeld && isStickyHeaderReady ? columns : null}
          {header}
          <tbody>
            {visibleRows.map((rowData, index) => (
              <ModelRow
                key={rowKeys[index] ?? `${rowData.originalIndex}`}
                rowData={rowData}
                visibleColumnKeySet={visibleColumnKeySet}
                ruledColumnKeySet={ruledColumnKeySet}
                compact={compact}
                detailed={index >= detailedRows.start && index < detailedRows.end}
                {...rowSheetState(rowData.model, sheet)}
              />
            ))}
            {visibleRows.length === 0 && (
              <EmptyStateRow message={emptyMessage} columnCount={columnKeys.length} />
            )}
          </tbody>
        </table>
      </div>
      {compact || rowHeight == null ? null : (
        <LeaderboardEdge
          rows={visibleRows}
          sort={rowsSort}
          rowHeight={rowHeight}
          tableScrollRef={tableScrollRef}
        />
      )}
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
  compact,
  searchedLabels,
}: SortControls &
  Pick<ModelTableProps, "searchedLabels"> & {
    visibleColumnKeySet: ReadonlySet<TableColumnKey>;
    ruledColumnKeySet: ReadonlySet<TableColumnKey>;
    compact: boolean;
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
        .map((column) => {
          const score = compact
            ? scoreMetricColumns.find((score) => score.key === column.key)
            : undefined;
          return (
            <SortableHeader
              key={column.key}
              label={column.label}
              keyName={column.key}
              compactScore={score?.name}
              className={[
                column.className,
                score ? "score-cell" : undefined,
                ruledColumnKeySet.has(column.key) ? "column-group-end" : undefined,
              ]
                .filter(Boolean)
                .join(" ")}
              {...controls}
            />
          );
        })}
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

function SortableHeader({
  label,
  keyName,
  className,
  sortState,
  onSort,
  onTooltip,
  onTooltipEnd,
  compactScore,
}: SortControls & {
  label: ReactNode;
  keyName: SortKey;
  className?: string;
  compactScore?: string;
}) {
  const sortDirection = sortState.key === keyName ? sortState.direction : "none";
  return (
    <th className={className} aria-sort={sortDirection} data-column-key={keyName}>
      <button
        className="header-button sort-button"
        aria-label={compactScore ? `Sort by ${compactScore}` : undefined}
        data-sort-state={sortDirection}
        type="button"
        onClick={(event) => {
          onSort(keyName);
          // A finger cannot rest on a header, so the tap that sorts also opens its card. A compact score has its own label, and a card would catch a second tap.
          if (!compactScore && !canHover()) onTooltip(event, keyName);
        }}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") onTooltip(event, keyName);
        }}
        onFocus={(event) => onTooltip(event, keyName)}
        onPointerLeave={onTooltipEnd}
        onBlur={onTooltipEnd}
      >
        {label}
        <span className="sort-indicator" />
      </button>
    </th>
  );
}
