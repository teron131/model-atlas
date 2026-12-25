/** One model's benchmark results in the sheet, and the row, track and card request a comparison of two models lays out side by side. */

import { ChevronDown } from "lucide-react";
import type { CSSProperties, FocusEvent, MouseEvent, ReactNode } from "react";

import {
  BENCHMARK_DISPLAY_GROUPS,
  benchmarkDisplayGroup,
} from "../../../src/model-atlas/benchmarks/catalog";
import { DomainChip, primaryDomain } from "../../shared/DomainShares";
import { benchmarkLabels } from "../shared/benchmark-display";
import { RatioTrack, ScoreMeter } from "../shared/Marks";
import { providerBrandColor } from "../shared/provider-theme";
import { columnMedianNote, isDrawableRatio } from "../shared/resource-ratio";
import { BenchmarkDetails, BenchmarkHeading } from "../table/BenchmarkTooltip";
import {
  benchmarkMetricColumns,
  isAmountColumn,
  TABLE_COLUMN_GROUP_LABELS,
  type TableColumnKey,
} from "../table/column-registry";
import type { TooltipEnd } from "../table/ColumnTooltip";
import { formatDashboardMetric } from "../table/format";
import {
  benchmarkDisplayValue,
  benchmarkMeterValue,
  type TableRow,
} from "../table/leaderboard-rows";
import type { DashboardColumnTooltip } from "../table/tooltips";
import type { SheetEntry } from "./entries";
import { SheetSection } from "./Sections";

import styles from "./model-sheet.module.css";

export type BenchmarkCards = { open: TableColumnKey | undefined } & (
  | {
      content: DashboardColumnTooltip | undefined;
      toggle: (event: MouseEvent<Element>, key: TableColumnKey) => void;
    }
  | {
      show: (event: MouseEvent<Element> | FocusEvent<Element>, key: TableColumnKey) => void;
      end: TooltipEnd;
    }
);

// The exported card's benchmark lists take this many columns.
const CARD_COLUMNS = 3;

export type BenchmarkResult = {
  value: number;
  text: string;
  meter: number | null;
  ratio: number | null;
};

/** One model's benchmark results in the table's evidence groups, each with the table's meter across the observed range. */
export function BenchmarkEvidence({ entry, cards }: { entry: SheetEntry; cards: BenchmarkCards }) {
  const color = providerBrandColor(entry.row.model.provider);
  const groups = BENCHMARK_DISPLAY_GROUPS.map((key) => {
    const columns = benchmarkMetricColumns.filter(
      (column) => benchmarkDisplayGroup(column.benchmark) === key,
    );
    const rows = columns.flatMap((column) => {
      const result = benchmarkResult(entry.row, column);
      if (result == null) return [];
      return [
        {
          key: column.key,
          label: benchmarkLabels[column.benchmark] ?? column.label,
          domain: primaryDomain(column.benchmark),
          result,
        },
      ];
    });
    return { key, label: TABLE_COLUMN_GROUP_LABELS[key], rows, total: columns.length };
  }).filter((group) => group.total > 0);
  return (
    <SheetSection id="model-sheet-benchmarks" title="Benchmarks">
      {groups.map((group) => (
        <div key={group.key} className={styles.benchmarkGroup}>
          <h4>
            {group.label}
            <small>
              {group.rows.length} of {group.total} measured
            </small>
          </h4>
          {group.rows.length ? (
            <ul
              className={styles.benchmarks}
              style={
                {
                  "--card-benchmark-rows": Math.ceil(group.rows.length / CARD_COLUMNS),
                } as CSSProperties
              }
            >
              {group.rows.map(({ key, label, domain, result }) => (
                <BenchmarkRow
                  key={key}
                  column={key}
                  cards={cards}
                  name={label}
                  chip={domain && <DomainChip domain={domain.domain} name={domain.name} />}
                >
                  <span className={styles.benchmarkCell} title={columnMedianNote(result.ratio)}>
                    <strong>{result.text}</strong>
                    <BenchmarkTrack result={result} color={color} />
                  </span>
                </BenchmarkRow>
              ))}
            </ul>
          ) : null}
        </div>
      ))}
    </SheetSection>
  );
}

/** A benchmark result's mark: its star on the benchmark's observed range, or for an amount the table's bar from the column median, and an empty track where it has neither. */
export function BenchmarkTrack({
  result,
  color,
}: {
  result: BenchmarkResult;
  color: string | undefined;
}) {
  if (result.meter != null) return <ScoreMeter score={result.meter} color={color} />;
  return result.ratio != null ? <RatioTrack ratio={result.ratio} color={color} /> : <span />;
}

/** Only the benchmark name opens its card so reading across the results never triggers a preview. */
export function BenchmarkRow({
  column,
  cards,
  name,
  chip,
  className,
  children,
}: {
  column: TableColumnKey;
  cards: BenchmarkCards;
  name: string;
  chip: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const open = cards.open === column;
  const content = open && "toggle" in cards ? cards.content : undefined;
  return (
    <li className={className} data-open={open || undefined}>
      {"toggle" in cards ? (
        <button
          type="button"
          className={styles.benchmarkName}
          aria-expanded={open}
          onClick={(event) => cards.toggle(event, column)}
        >
          <span className={styles.benchmarkLabel}>
            {chip}
            {name}
          </span>
          {content?.benchmark && (
            <span className={styles.expandedHeading} data-capture-exclude>
              <BenchmarkHeading title={content.title} facts={content.benchmark} />
            </span>
          )}
          <ChevronDown size={14} aria-hidden="true" data-capture-exclude />
        </button>
      ) : (
        <span
          className={styles.benchmarkName}
          tabIndex={0}
          onMouseEnter={(event) => cards.show(event, column)}
          onMouseLeave={cards.end}
          onFocus={(event) => cards.show(event, column)}
          onBlur={cards.end}
        >
          {chip}
          {name}
        </span>
      )}
      {children}
      {content?.benchmark && (
        <div className={styles.benchmarkDetails} data-capture-exclude>
          <BenchmarkDetails title={content.title} body={content.body} facts={content.benchmark} />
        </div>
      )}
    </li>
  );
}

export function benchmarkResult(
  row: TableRow,
  column: (typeof benchmarkMetricColumns)[number],
): BenchmarkResult | null {
  const value = benchmarkDisplayValue(row, column);
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const ratio = isAmountColumn(column) ? row.metricRatios[column.key] : null;
  return {
    value,
    text: formatDashboardMetric(value, column),
    meter: benchmarkMeterValue(row, column),
    // A result reported as an amount draws the table's bar from the column median rather than a score track.
    ratio: isDrawableRatio(ratio) ? ratio : null,
  };
}
