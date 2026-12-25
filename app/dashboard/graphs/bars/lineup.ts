/** Select the automatic Bars lineup and rank each column's readings, including marked estimates, before the view lays out its panels. */

import { groupBy } from "../../../../src/model-atlas/runtime";
import { modelVariantKey } from "../../../../src/model-atlas/stats/model-variants";
import { modelLinkName } from "../../shared/model-display";
import { type MeasuredColumn, measuredColumn, type Reading } from "../../table/column-readings";
import {
  benchmarkColumnKeys,
  columnBenchmark,
  type TableColumnKey,
  type TableColumnRun,
  tableColumnRuns,
} from "../../table/column-registry";
import type { TableRow } from "../../table/leaderboard-rows";
import { sortedRows, sorters } from "../../table/sort";

// A lab is in the lineup when its best-measured model has results on at least this share of what the best-measured model of any lab has: sources benchmark broadly the labs people follow.
const NOTABLE_LAB_COVERAGE = 1 / 3;
// A lab's current series is what it released within this many days of its newest model; a longer window brings back the cheaper lines a new generation replaced, such as Gemini 3.8 Flash beside Gemini 4.
const CURRENT_SERIES_DAYS = 75;
const DAY_MS = 86_400_000;
export type RankedBar = { key: string; row: TableRow; reading: Reading };
/** `ranked` holds selected and located efforts with a reading, best first; `total` counts all efforts with one. */
export type BarPanelData = {
  column: MeasuredColumn;
  ranked: RankedBar[];
  total: number;
};
type PanelGroup = { key: TableColumnRun["group"]; panels: BarPanelData[] };

/** A selected model brings every displayed effort, but a search hit adds only the located effort. */
export function buildBarPanels(
  rows: readonly TableRow[],
  columnKeys: readonly TableColumnKey[],
  selectedModelIds: ReadonlySet<string>,
  located: readonly TableRow[],
) {
  const shownVariants = new Set<string>();
  for (const { model } of rows) {
    const id = modelLinkName(model);
    if (id != null && selectedModelIds.has(id)) shownVariants.add(modelVariantKey(model));
  }
  for (const { model } of located) shownVariants.add(modelVariantKey(model));
  // A benchmark brings every measure it reports, whatever columns the table shows, so its panel's tabs are whole; the shown columns pick the tab it opens on.
  const keys = columnKeys.flatMap((key) => {
    const benchmark = columnBenchmark(key);
    return benchmark == null ? [key] : benchmarkColumnKeys(benchmark);
  });
  const panels = rankColumns(rows, [...new Set(keys)], shownVariants);
  return { groups: panelGroups(panels), shownVariants };
}

/**
 * Within each notable lab's current series, drop a model if a sibling at least as new beats it on Intelligence at the same price or less.
 * Undated models belong to no series; an unpriced model yields to an equally recent or newer, stronger sibling with a price.
 */
export function lineupModelIds(rows: readonly TableRow[]): ReadonlySet<string> {
  const measured = (row: TableRow) =>
    Object.values(row.model.benchmarks ?? {}).filter((value) => value != null).length;
  const released = (row: TableRow) => Date.parse(row.model.release_date ?? "");
  const price = (row: TableRow) => row.model.cost?.blended_price ?? null;
  const intelligence = (row: TableRow) => row.model.scores.intelligence_score;
  const notable = Math.max(...rows.map(measured)) * NOTABLE_LAB_COVERAGE;
  const labs = groupBy(
    rows.filter((row) => !Number.isNaN(released(row))),
    (row) => row.model.provider,
  );
  const keys = new Set<string>();
  for (const lab of labs.values()) {
    if (Math.max(...lab.map(measured)) < notable) continue;
    const newest = Math.max(...lab.map(released));
    const current = lab.filter((row) => newest - released(row) <= CURRENT_SERIES_DAYS * DAY_MS);
    for (const row of current) {
      const superseded = current.some((other) => {
        const otherPrice = price(other);
        const ownPrice = price(row);
        return (
          released(other) >= released(row) &&
          intelligence(other) > intelligence(row) &&
          otherPrice != null &&
          (ownPrice == null || otherPrice <= ownPrice)
        );
      });
      if (!superseded) keys.add(modelVariantKey(row.model));
    }
  }
  return new Set(
    rows
      .filter((row) => keys.has(modelVariantKey(row.model)))
      .flatMap((row) => modelLinkName(row.model) ?? []),
  );
}

/** Rank before filtering so the panel counts every row with a reading, but omit a panel with no visible readings. */
function rankColumns(
  rows: readonly TableRow[],
  columnKeys: readonly TableColumnKey[],
  shownVariants: ReadonlySet<string>,
): BarPanelData[] {
  return columnKeys.flatMap((key) => {
    const column = measuredColumn(key);
    if (column == null) return [];
    const readings = sortedRows(rows, {
      key: column.key,
      direction: sorters[column.key].direction,
    }).flatMap((row) => {
      const reading = column.read(row);
      return reading == null ? [] : [{ key: modelVariantKey(row.model), row, reading }];
    });
    const ranked = readings.filter(({ key }) => shownVariants.has(key));
    return ranked.length === 0 ? [] : [{ column, ranked, total: readings.length }];
  });
}

/** The panels split by the table's column groups, which the view shows one at a time. */
function panelGroups(panels: readonly BarPanelData[]): PanelGroup[] {
  const runs = tableColumnRuns(panels.map(({ column }) => column.key));
  return runs.map((run, index) => ({
    key: run.group,
    panels: panels.slice(run.first, runs[index + 1]?.first ?? panels.length),
  }));
}
