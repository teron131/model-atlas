"use client";

/** The model sheet's section frame, its facts, scores, and resources for one model or an aligned comparison of two, and the rule that names the better of two compared values. */

import { Clock3, Coins, Layers } from "lucide-react";
import type { ReactNode, Ref } from "react";

import { competitionRank, finiteNumber } from "../../../src/model-atlas/math-utils";
import type { ModelAtlasModel } from "../../../src/model-atlas/stats/types";
import {
  displayedGap,
  formatContext,
  formatCost,
  formatEvidenceSupport,
  formatScore,
} from "../shared/format";
import { ModalityIcons, RatioTrack, ScoreMeter } from "../shared/Marks";
import { providerBrandColor } from "../shared/provider-theme";
import {
  columnMedianNote,
  formatResourceRatio,
  isDrawableRatio,
  ratioCoverageNote,
} from "../shared/resource-ratio";
import { speedMetricColumns, type TableColumnKey } from "../table/column-registry";
import { resourceRatioColumns, scoreMetricColumns } from "../table/Columns";
import { formatDashboardMetric } from "../table/format";
import { contextWindowValue, dashboardMetricValue, type TableRow } from "../table/leaderboard-rows";
import type { SortDirection } from "../table/sort";
import { populationNoun, type SheetEntry } from "./entries";

import styles from "./model-sheet.module.css";

type ScoreGetter = (model: ModelAtlasModel) => number | null;
/** Where a compared value stands against the other in its row's direction. */
type Lead = "better" | "worse";
/** How a row's values differ: by points on a score scale, or by proportion for amounts. */
type Difference = "points" | "proportion";
/** One compared value: whether it leads, and for the better value its margin over the other. */
type Comparison = { lead?: Lead; delta?: string };

const RESOURCE_ICONS = { cost: Coins, time: Clock3, tokens: Layers };
const SPEED_LABELS = {
  throughput: "Tokens/sec",
  latency: "First token",
  e2eLatency: "Full response",
};

const PRICES: {
  label: string;
  column: TableColumnKey;
  value: (model: ModelAtlasModel) => number | null | undefined;
}[] = [
  { label: "Input", column: "inputPrice", value: (model) => model.cost?.weighted_input },
  {
    label: "Cache read",
    column: "cacheReadPrice",
    value: (model) => model.cost?.weighted_cache_read,
  },
  { label: "Output", column: "outputPrice", value: (model) => model.cost?.weighted_output },
];

/** The section IDs also locate the change history and position sections in saved images. */
export function SheetSection({
  id,
  title,
  detail,
  children,
  ref,
  busy,
}: {
  id: string;
  title: string;
  detail?: ReactNode;
  children: ReactNode;
  ref?: Ref<HTMLElement>;
  busy?: boolean;
}) {
  return (
    <section ref={ref} className={styles.section} aria-labelledby={id} aria-busy={busy}>
      <h3 id={id}>
        {title}
        {detail == null ? null : (
          <>
            {" "}
            <small>{detail}</small>
          </>
        )}
      </h3>
      {children}
    </section>
  );
}

function Fact({ label, values }: { label: string; values: ReactNode[] }) {
  return (
    <div className={styles.fact}>
      <dt>{label}</dt>
      {values.map((value, index) => (
        <dd key={index}>{value}</dd>
      ))}
    </div>
  );
}

/** In a comparison the margin column is always drawn, empty for the trailing value, so each cell keeps the same tracks and values stay aligned. */
function ComparedValue({
  text,
  comparison,
  comparing,
  className,
}: {
  text: string;
  comparison: Comparison;
  comparing: boolean;
  className?: string;
}) {
  return (
    <>
      <strong className={className}>
        {text}
        <BetterNote lead={comparison.lead} />
      </strong>
      {comparing ? <Delta comparison={comparison} /> : null}
    </>
  );
}

function Delta({ comparison }: { comparison: Comparison }) {
  return <span className={styles.delta}>{comparison.delta}</span>;
}

/** The better value's lead, which the sheet otherwise shows only as ink and dimming, spoken to screen readers. */
export function BetterNote({ lead }: { lead?: Lead }) {
  return lead === "better" ? <span className="visually-hidden"> (better)</span> : null;
}

export function Facts({ entries }: { entries: readonly SheetEntry[] }) {
  const models = entries.map((entry) => entry.row.model);
  return (
    <dl className={styles.facts}>
      <Fact
        label="Released"
        values={models.map((model) => model.release_date?.slice(0, 10) ?? "-")}
      />
      <Fact
        label="Context"
        values={models.map((model) => formatContext(contextWindowValue(model)))}
      />
      <Fact
        label="Open weights"
        values={models.map((model) =>
          model.open_weights == null ? "-" : model.open_weights ? "Yes" : "No",
        )}
      />
      <Fact
        label="Input"
        values={models.map((model) => (
          <ModalityIcons key={model.id ?? model.name} inputs={model.modalities?.input} />
        ))}
      />
    </dl>
  );
}

export function Scores({ entries }: { entries: readonly SheetEntry[] }) {
  const populations = [
    ...new Set(entries.map((entry) => `${entry.rows.length} ${populationNoun(entry)}`)),
  ].join(" · ");
  const comparing = entries.length > 1;
  return (
    <SheetSection id="model-sheet-scores" title="Scores" detail={<>Rank among {populations}</>}>
      <div className={styles.scoreHead} aria-hidden="true">
        <span />
        {entries.map((entry) => (
          <span key={entry.slot} className={styles.scoreCell}>
            <span />
            <span>Rank</span>
            <span className={styles.support}>Support</span>
          </span>
        ))}
      </div>
      <ul className={styles.scores}>
        {scoreMetricColumns.map(({ key, name, icon, score, support }) => {
          const values = entries.map((entry) => finiteNumber(score(entry.row.model)));
          const comparisons = compareValues(
            values,
            values.map(formatScore),
            "descending",
            "points",
          );
          return (
            <li key={key} className={styles.score}>
              <span className={styles.scoreLabel}>
                {icon}
                <span>{name}</span>
              </span>
              {entries.map((entry, index) => {
                const model = entry.row.model;
                const value = values[index]!;
                const comparison = comparisons[index]!;
                const rank = scoreRank(entry.rows, value, score);
                return (
                  <span key={entry.slot} className={styles.scoreCell} data-lead={comparison.lead}>
                    <span className={styles.scoreReading}>
                      <ComparedValue
                        text={formatScore(value)}
                        comparison={comparison}
                        comparing={comparing}
                        className={styles.scoreValue}
                      />
                    </span>
                    <span className={styles.rank}>
                      {rank == null ? "-" : `#${rank.rank}`}
                      {rank == null ? null : (
                        <span className="visually-hidden"> of {rank.total}</span>
                      )}
                    </span>
                    <span className={styles.support}>{formatEvidenceSupport(support(model))}</span>
                    {value != null && (
                      <ScoreMeter score={value} color={providerBrandColor(model.provider)} />
                    )}
                  </span>
                );
              })}
            </li>
          );
        })}
      </ul>
    </SheetSection>
  );
}

export function Resources({ entries }: { entries: readonly SheetEntry[] }) {
  const models = entries.map((entry) => entry.row.model);
  const comparing = entries.length > 1;
  return (
    <SheetSection id="model-sheet-resources" title="Resources" detail="1× is the benchmark median">
      <dl className={styles.ratios}>
        {resourceRatioColumns.map(({ kind, name, better }) => {
          const Icon = RESOURCE_ICONS[kind];
          const ratios = entries.map((entry) => entry.row.resourceRatios[kind].ratio);
          const comparisons = compareValues(
            ratios,
            ratios.map(formatResourceRatio),
            better,
            "proportion",
          );
          return (
            <div key={kind}>
              <dt className={styles.scoreLabel}>
                <Icon aria-hidden="true" />
                <span>{name}</span>
              </dt>
              {entries.map((entry, index) => {
                const summary = entry.row.resourceRatios[kind];
                return (
                  <BarredValue
                    key={entry.slot}
                    title={ratioCoverageNote(summary)}
                    text={formatResourceRatio(summary.ratio)}
                    comparison={comparisons[index]!}
                    comparing={comparing}
                    ratio={summary.ratio}
                    entry={entry}
                  />
                );
              })}
            </div>
          );
        })}
      </dl>
      <div className={styles.amounts}>
        <div>
          <h4 className={styles.amountsTitle}>Price per million tokens</h4>
          <dl className={styles.blend}>
            <Fact
              label="Long sessions"
              values={models.map((model) => formatCost(model.cost?.blended_price_long_sessions))}
            />
            <Amount
              label="Blended"
              column="blend"
              entries={entries}
              amounts={models.map((model) => model.cost?.blended_price)}
              format={formatCost}
              direction="ascending"
            />
            <Fact
              label="Short tasks"
              values={models.map((model) => formatCost(model.cost?.blended_price_short_tasks))}
            />
          </dl>
          <dl>
            {PRICES.map(({ label, column, value }) => (
              <Amount
                key={column}
                label={label}
                column={column}
                entries={entries}
                amounts={models.map(value)}
                format={formatCost}
                direction="ascending"
              />
            ))}
          </dl>
        </div>
        <div>
          <h4 className={styles.amountsTitle}>Speed</h4>
          <dl>
            {speedMetricColumns.map((column) => (
              <Amount
                key={column.key}
                label={SPEED_LABELS[column.key]}
                column={column.key}
                entries={entries}
                amounts={models.map((model) => dashboardMetricValue(model, column))}
                format={(amount) => formatDashboardMetric(amount, column)}
                direction={column.direction}
              />
            ))}
          </dl>
        </div>
      </div>
    </SheetSection>
  );
}

/** Comparisons show each amount against its column median as well as the other model. */
function Amount<T>({
  label,
  column,
  entries,
  amounts,
  format,
  direction,
}: {
  label: string;
  column: TableColumnKey;
  entries: readonly SheetEntry[];
  amounts: T[];
  format: (amount: T) => string;
  direction: SortDirection;
}) {
  const texts = amounts.map(format);
  if (entries.length === 1) return <Fact label={label} values={texts} />;
  const comparisons = compareValues(amounts, texts, direction, "proportion");
  return (
    <div className={styles.fact}>
      <dt>{label}</dt>
      {entries.map((entry, index) => {
        const ratio = entry.row.metricRatios[column];
        return (
          <BarredValue
            key={entry.slot}
            title={columnMedianNote(ratio)}
            text={texts[index]!}
            comparison={comparisons[index]!}
            comparing
            ratio={ratio}
            entry={entry}
          />
        );
      })}
    </div>
  );
}

function BarredValue({
  title,
  text,
  comparison,
  comparing,
  ratio,
  entry,
}: {
  title: string | undefined;
  text: string;
  comparison: Comparison;
  comparing: boolean;
  ratio: number | null | undefined;
  entry: SheetEntry;
}) {
  return (
    <dd className={styles.ratioCell} data-lead={comparison.lead} title={title}>
      <ComparedValue text={text} comparison={comparison} comparing={comparing} />
      {isDrawableRatio(ratio) && (
        <RatioTrack ratio={ratio} color={providerBrandColor(entry.row.model.provider)} />
      )}
    </dd>
  );
}

/**
 * In a comparison, mark the better of two values in its row's direction and give it its margin, so each column's wins and their size read at a glance.
 * Values that read the same at their displayed precision, missing values, rows without a plain direction, and single sheets mark nothing.
 */
export function compareValues(
  values: readonly unknown[],
  texts: readonly string[],
  direction: SortDirection | null,
  difference: Difference,
): Comparison[] {
  const [first, second] = values;
  if (
    values.length !== 2 ||
    direction == null ||
    typeof first !== "number" ||
    typeof second !== "number" ||
    !Number.isFinite(first) ||
    !Number.isFinite(second) ||
    texts[0] === texts[1]
  ) {
    return values.map(() => ({}));
  }
  const betterIndex = (direction === "descending" ? first > second : first < second) ? 0 : 1;
  const [better, worse] = betterIndex === 0 ? [first, second] : [second, first];
  // A points margin is read from the displayed numbers, so it always matches the values on screen whatever scale the source reports.
  const delta =
    difference === "points"
      ? `+${displayedGap(texts[betterIndex]!, texts[1 - betterIndex]!).toFixed(1)}`
      : proportion(better, worse, direction);
  return values.map((_, index) =>
    index === betterIndex ? { lead: "better", delta } : { lead: "worse" },
  );
}

/** An amount's margin as a share of the other value: how much less it spends or takes, or how much more it delivers, as a multiple once it doubles. */
function proportion(better: number, worse: number, direction: SortDirection): string | undefined {
  if (!(better > 0 && worse > 0)) return undefined;
  if (direction === "ascending") return `−${percent(1 - better / worse)}`;
  const ratio = better / worse;
  return ratio < 2 ? `+${percent(ratio - 1)}` : `${ratio.toPrecision(2)}×`;
}

function percent(fraction: number): string {
  const value = fraction * 100;
  return `${value < 1 ? value.toFixed(1) : Math.round(value)}%`;
}

/** A score's place among those of a sheet model's display population. */
function scoreRank(rows: readonly TableRow[], score: number | null, get: ScoreGetter) {
  if (score == null) return null;
  const scores = rows.flatMap((row) => finiteNumber(get(row.model)) ?? []);
  return { rank: competitionRank(scores, score), total: scores.length };
}
