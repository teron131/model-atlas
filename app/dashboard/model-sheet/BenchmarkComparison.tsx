"use client";

/** A comparison's benchmark evidence: every benchmark either model measured as one row leaning from a centre line toward the model that leads it and opening the card its leaderboard header does, with the rows arranged as the table groups them, by lead, or by label, and the leads counted per model over the whole list and over each group. */

import type { CSSProperties, ReactNode } from "react";

import {
  BENCHMARK_DISPLAY_GROUPS,
  BENCHMARK_DOMAINS,
  type BenchmarkDisplayGroup,
  benchmarkDisplayGroup,
} from "../../../src/model-atlas/benchmarks/catalog";
import { DomainChip, type DomainShare, domainShares } from "../../shared/DomainShares";
import { formatResourceRatio } from "../../shared/resource-ratio-display";
import { GraphToggle } from "../graphs/GraphToggle";
import { benchmarkLabels } from "../shared/benchmark-display";
import { providerBrandColor } from "../shared/provider-theme";
import {
  benchmarkMetricColumns,
  isAmountColumn,
  TABLE_COLUMN_GROUP_LABELS,
  type TableColumnKey,
} from "../table/column-registry";
import { displayedGap } from "../table/format";
import type { DashboardUrlState } from "../url-state";
import { useUrlState } from "../use-url-state";
import { comparedNames, type SheetEntry } from "./entries";
import { arrangeModelSheetComparison } from "./open";
import {
  type BenchmarkCards,
  type BenchmarkResult,
  benchmarkResult,
  BetterNote,
  cardName,
  cardRow,
  compareValues,
} from "./Sections";

import styles from "./model-sheet.module.css";

type Arrangement = DashboardUrlState["compare-by"];
/** One of the two compared models, by its place in the sheet's columns. */
type Side = 0 | 1;
type Pair<T> = readonly [T, T];

type Row = {
  key: TableColumnKey;
  name: string;
  /** Its primary label; an index mixes every label and has none. */
  label: DomainShare | undefined;
  group: BenchmarkDisplayGroup;
  results: Pair<BenchmarkResult | null>;
  /** The model whose result is better; absent where one model has none or both read the same. */
  leader: Side | undefined;
  /** The leader's margin as the sheet prints it. */
  margin: string | undefined;
  /** The lead's size in points, the gap between the two results as printed; an amount's lead, which prints as a proportion, takes the points between its results on the benchmark's 0–100 meter, or none where a result has no meter. */
  gap: number;
};

/** A `contested` group counts each model's leads in that model's column; any other belongs to one model or to neither, and gives its size beside its title. */
type Group = { key: string; title: ReactNode; rows: Row[]; contested: boolean };

type Bar = { side: Side; share: number; color: string | undefined; margin?: string };

const SIDES: Pair<Side> = [0, 1];
// The exported card sets each group's rows in this many columns.
const CARD_COLUMNS = 2;

// The table's own arrangement comes first and is the one a comparison opens in.
const ARRANGEMENTS: { key: Arrangement; label: string; title: string }[] = [
  { key: "table", label: "Table", title: "The leaderboard's groups and order" },
  { key: "lead", label: "Lead", title: "Each model's leads, largest first" },
  { key: "label", label: "Label", title: "Grouped by each benchmark's primary label" },
];

export function BenchmarkComparison({
  entries,
  cards,
}: {
  entries: Pair<SheetEntry>;
  cards: BenchmarkCards;
}) {
  const [arrangement] = useUrlState("compare-by");
  const rows = comparedRows(entries);
  const names = comparedNames(entries);
  const colors = pair((side) => providerBrandColor(entries[side].row.model.provider));
  const shared = rows.filter(isShared).length;
  const leads = ledCounts(rows);
  const mostLeads = Math.max(1, ...leads);
  // Every bar is scaled to the list's longest lead, so bars compare across groups and arrangements; leads all under a point stay short.
  const longest = Math.max(1, ...rows.map((row) => row.gap));
  const groups = arranged(arrangement, rows, names).filter((group) => group.rows.length > 0);
  return (
    <section className={styles.section} aria-labelledby="model-sheet-benchmarks">
      <h3 id="model-sheet-benchmarks">
        Benchmarks{" "}
        <small>
          {shared} measured by both
          {shared < rows.length ? ` · ${rows.length - shared} by one` : ""}
        </small>
      </h3>
      <div className={styles.leanArrange} data-capture-exclude>
        <GraphToggle
          legend="Arrange benchmarks by"
          options={ARRANGEMENTS}
          selectedKey={arrangement}
          onSelect={arrangeModelSheetComparison}
        />
      </div>
      <div className={styles.leans}>
        <p className={`${styles.leanRow} ${styles.leanTally}`}>
          <span>Leads</span>
          <Count name={names[0]} count={leads[0]} behind={leads[0] < leads[1]} />
          <Lean
            bars={SIDES.map((side) => ({
              side,
              share: leads[side] / mostLeads,
              color: colors[side],
            }))}
          />
          <Count name={names[1]} count={leads[1]} behind={leads[1] < leads[0]} />
        </p>
        {groups.map((group) => {
          // A group headed by its label's chip leaves the chip off its rows, and an index among labelled rows has none: both keep the chip's room, so names share a left edge.
          const chipRoom = group.rows.some(({ label }) => label != null);
          return (
            <div key={group.key} className={styles.benchmarkGroup}>
              <GroupHead group={group} names={names} />
              <ul
                className={styles.benchmarks}
                style={
                  {
                    "--card-benchmark-rows": Math.ceil(group.rows.length / CARD_COLUMNS),
                  } as CSSProperties
                }
              >
                {group.rows.map((row) => (
                  <li key={row.key} className={styles.leanRow} {...cardRow(cards, row.key)}>
                    <span className={styles.benchmarkName} {...cardName(cards, row.key)}>
                      {row.label != null && arrangement !== "label" ? (
                        <DomainChip domain={row.label.domain} name={row.label.name} />
                      ) : chipRoom ? (
                        <span className={styles.leanNoChip} />
                      ) : null}
                      {row.name}
                    </span>
                    <Result row={row} side={0} />
                    <Lean
                      bars={
                        row.leader == null
                          ? []
                          : [
                              {
                                side: row.leader,
                                share: row.gap / longest,
                                color: colors[row.leader],
                                margin: row.margin,
                              },
                            ]
                      }
                    />
                    <Result row={row} side={1} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function GroupHead({ group, names }: { group: Group; names: Pair<string> }) {
  const counts = ledCounts(group.rows);
  return (
    <h4 className={`${styles.leanRow} ${styles.leanHead}`}>
      {group.contested ? (
        <>
          <span>{group.title}</span>
          <Count name={names[0]} count={counts[0]} behind={counts[0] < counts[1]} />
          <span />
          <Count name={names[1]} count={counts[1]} behind={counts[1] < counts[0]} />
        </>
      ) : (
        <span>
          {group.title} <small>{group.rows.length}</small>
        </span>
      )}
    </h4>
  );
}

/** The centre line with each bar growing from it toward its model's column, as long as its share of the room, and its margin read past the bar's end. */
function Lean({ bars }: { bars: readonly Bar[] }) {
  return (
    <span className={styles.lean}>
      {bars.map(({ side, share, color, margin }) => {
        const placed = {
          "data-side": side === 0 ? "first" : "second",
          style: { "--lean": share, "--lean-color": color } as CSSProperties,
        };
        return (
          <span key={side}>
            <span className={styles.leanBar} aria-hidden="true" {...placed} />
            {margin == null ? null : (
              <span className={`${styles.delta} ${styles.leanMargin}`} {...placed}>
                {margin}
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

function Result({ row, side }: { row: Row; side: Side }) {
  const result = row.results[side];
  const lead = row.leader == null ? undefined : row.leader === side ? "better" : "worse";
  return (
    <strong
      data-lead={lead}
      data-none={result == null || undefined}
      title={
        result?.ratio == null ? undefined : `${formatResourceRatio(result.ratio)} the column median`
      }
    >
      {result?.text ?? "-"}
      <BetterNote lead={lead} />
    </strong>
  );
}

/** A count in a model's column, which only its place says is that model's, so the name is spoken with it. */
function Count({ name, count, behind }: { name: string; count: number; behind: boolean }) {
  return (
    <span className={styles.leanCount} data-behind={behind || undefined}>
      <span className="visually-hidden">{name}: </span>
      {count}
    </span>
  );
}

/** Every benchmark either model measured, in the table's order. */
function comparedRows(entries: Pair<SheetEntry>): Row[] {
  return benchmarkMetricColumns.flatMap((column) => {
    const results = pair((side) => benchmarkResult(entries[side].row, column));
    const [first, second] = results;
    if (first == null && second == null) return [];
    // Results reported as amounts differ by proportion; every other result by points on its own scale.
    const amount = isAmountColumn(column);
    const [firstMark, secondMark] = compareValues(
      [first?.value, second?.value],
      [first?.text ?? "-", second?.text ?? "-"],
      column.direction,
      amount ? "proportion" : "points",
    );
    return [
      {
        key: column.key,
        name: benchmarkLabels[column.benchmark] ?? column.label,
        label: domainShares(column.benchmark)[0],
        group: benchmarkDisplayGroup(column.benchmark),
        results,
        leader: firstMark?.lead === "better" ? 0 : secondMark?.lead === "better" ? 1 : undefined,
        margin: firstMark?.delta ?? secondMark?.delta,
        gap: first == null || second == null ? 0 : leadPoints(first, second, amount),
      },
    ];
  });
}

function leadPoints(first: BenchmarkResult, second: BenchmarkResult, amount: boolean): number {
  if (!amount) return displayedGap(first.text, second.text);
  return first.meter == null || second.meter == null ? 0 : Math.abs(first.meter - second.meter);
}

function arranged(arrangement: Arrangement, rows: readonly Row[], names: Pair<string>): Group[] {
  if (arrangement === "lead") {
    return [
      ...SIDES.map((side) => ({
        key: `lead-${side}`,
        title: `${names[side]} leads`,
        rows: rows.filter((row) => row.leader === side).sort((a, b) => b.gap - a.gap),
        contested: false,
      })),
      {
        key: "level",
        title: "Level",
        rows: rows.filter((row) => isShared(row) && row.leader == null),
        contested: false,
      },
      {
        key: "alone",
        title: "Measured by one",
        rows: rows.filter((row) => !isShared(row)),
        contested: false,
      },
    ];
  }
  if (arrangement === "label") {
    const labelled = (rows: readonly Row[], key: string, title: ReactNode): Group => ({
      key,
      title,
      rows: [...rows].sort(byLean),
      contested: true,
    });
    return [
      labelled(
        rows.filter((row) => row.label == null),
        "indexes",
        TABLE_COLUMN_GROUP_LABELS.indexes,
      ),
      ...BENCHMARK_DOMAINS.map(({ key, name }) =>
        labelled(
          rows.filter((row) => row.label?.domain === key),
          key,
          <>
            <DomainChip domain={key} />
            {name}
          </>,
        ),
      ),
    ];
  }
  return BENCHMARK_DISPLAY_GROUPS.map((key) => ({
    key,
    title: TABLE_COLUMN_GROUP_LABELS[key],
    rows: rows.filter((row) => row.group === key),
    contested: true,
  }));
}

/** The first model's largest lead first, down through results that read the same to the second model's largest lead, then the benchmarks only one model measured. */
function byLean(a: Row, b: Row): number {
  const order = (row: Row): Pair<number> => {
    if (!isShared(row)) return [3, 0];
    if (row.leader === 0) return [0, -row.gap];
    return row.leader === 1 ? [2, row.gap] : [1, 0];
  };
  const [band, within] = order(a);
  const [otherBand, otherWithin] = order(b);
  return band - otherBand || within - otherWithin;
}

function isShared(row: Row): boolean {
  return row.results[0] != null && row.results[1] != null;
}

function ledCounts(rows: readonly Row[]): Pair<number> {
  return pair((side) => rows.filter((row) => row.leader === side).length);
}

function pair<T>(of: (side: Side) => T): Pair<T> {
  return [of(0), of(1)];
}
