"use client";

/** The leaderboard drawn as bars: each column the table shows with a score, result, or amount becomes a panel, a benchmark's score and every resource it reports one panel with a tab for each, titled and explained as the column's card explains it, ranking the models the reader chooses, by default a lineup of each lab's current models as Artificial Analysis's charts preselect them, with any model the find field locates ranked among them, best first as a skyline of bars rising to their stars, each model named beneath its bars, a model's listed efforts side by side in its slot; the panels wrap two to a line where they fit, as Artificial Analysis sets its charts, one column group at a time, and pointing at a model lights it in every panel. */

import {
  type CSSProperties,
  memo,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import type { BenchmarkDomain, BenchmarkKey } from "../../../src/model-atlas/benchmarks/catalog";
import { BENCHMARK_CATALOG } from "../../../src/model-atlas/benchmarks/registry";
import {
  canonicalModelKey,
  reasoningEffortRank,
} from "../../../src/model-atlas/identity/normalization";
import { modelVariantKey } from "../../../src/model-atlas/stats/model-variants";
import { DomainChip, domainShares } from "../../shared/DomainShares";
import { formatResourceRatio } from "../../shared/resource-ratio-display";
import { DomainShareLegend } from "../../shared/ShareBar";
import { NOTHING_FOUND } from "../graphs/chart-data";
import { ChartFind, chartFindMatches, lastLocated, useChartFind } from "../graphs/ChartFind";
import { ChartReadout, type ReadoutEntry } from "../graphs/ChartReadout";
import { GraphToggle } from "../graphs/GraphToggle";
import { shadeFill, ShadeLegend, StarMark } from "../graphs/plot/Primitives";
import {
  MUTED_STAR_GLOW,
  type SkyStarRole,
  stillStarImage,
  stillStarSpan,
} from "../graphs/plot/sky-renderer";
import { openModelSheet } from "../model-sheet/open";
import { Checklist } from "../shared/Checklist";
import { modelName } from "../shared/model-display";
import { modelSearchDocument } from "../shared/model-filters";
import type { ModelSuggestionRow } from "../shared/ModelSuggestions";
import { providerChartColor, providerDisplayName, providerLogo } from "../shared/provider-theme";
import { useDismissibleDetails } from "../shared/use-dismissible-details";
import { modelLinkName } from "../url-state";
import { useUrlState } from "../use-url-state";
import { CAPABILITIES, formatWeight } from "./BenchmarkTooltip";
import {
  benchmarkColumnKeys,
  columnBenchmark,
  costMetricColumns,
  type DashboardMetricColumn,
  dashboardMetricColumns,
  isAmountColumn,
  type SortKey,
  speedMetricColumns,
  TABLE_COLUMN_GROUP_LABELS,
  type TableColumnKey,
  type TableColumnRun,
  tableColumnRuns,
  type TaskMetricColumn,
} from "./column-registry";
import { resourceRatioColumns, scoreColumnsByKey } from "./Columns";
import type { HeaderTooltipHandler } from "./ColumnTooltip";
import { ColumnWeightsLegend } from "./ColumnWeightsMap";
import { formatContext, formatDashboardMetric, formatOrdinal, formatScore } from "./format";
import {
  benchmarkCellResult,
  contextWindowValue,
  dashboardMetricValue,
  estimatedMetricValue,
  type TableRow,
} from "./leaderboard-rows";
import { sortedRows, sorters } from "./sort";
import type { DashboardColumnTooltip } from "./tooltips";

import graphs from "../graphs/graphs.module.css";
import checklist from "../shared/checklist.module.css";
import styles from "./leaderboard-bars.module.css";

// Panels sit two to a line where each keeps this width and its own minimum; narrower, a panel takes the line to itself.
const PANEL_MIN_WIDTH = 560;
const GRID_GAP = 28;
const QUIET = 0.3;
// A skyline gives each model a slot in rank order, a bar rising from zero to its star, and its lab's logo beneath; the lit and located models' names and values, or else the leader's, sit on one line above the tallest bar.
const SKYLINE = { label: 14, top: 30, rise: 70, logo: 12, logoGap: 7 };
// A bar is a rounded stick this wide, its lab's colour at `top` opacity under the star fading to `foot` at the baseline; a model's efforts stand `step` apart, a still star's width, so their stars sit side by side rather than piling into one, and keep to `share` of its slot, so the gap to the next model stays wider than the gaps within one.
const BAR = { width: 5, step: 11, share: 0.75, top: 0.7, foot: 0.08 };
// Every model is named at 45° beneath its logo, running down-left, so the first slot starts `inset` in; a slot narrower than `slot` would overlap its neighbours' names, so a panel too narrow to give every model that much, or its sticks their step, scrolls sideways instead, as Artificial Analysis's charts do.
const NAMES = { gap: 6, room: 80, characters: 20, inset: 60, slot: 15 };
// The median's reading stops this far short of the first slot.
const MEDIAN_GAP = 8;
// A lab is in the lineup when its best-measured model has results on at least this share of what the best-measured model of any lab has: sources benchmark broadly the labs people follow.
const NOTABLE_LAB_COVERAGE = 1 / 3;
// A lab's current series is what it released within this many days of its newest model; a longer window brings back the cheaper lines a new generation replaced, such as Gemini 3.8 Flash beside Gemini 4.
const CURRENT_SERIES_DAYS = 75;
const DAY_MS = 86_400_000;
// A benchmark panel's tabs, named for what each reads.
const MEASURES: Record<NonNullable<BarColumn["of"]>["measure"], string> = {
  score: "Score",
  cost: "Cost",
  seconds: "Time",
  tokens: "Tokens",
  output_tokens: "Output tokens",
};

/** What a panel reads from a row: the text its table cell prints, its 0–100 meter where the cell draws one, the amount behind it otherwise, and whether scoring estimated it. */
type Reading = { text: string; meter: number | null; amount: number; estimated: boolean };
type BarColumn = {
  key: SortKey;
  label: string;
  /** The score's mark, which a score column's panel carries as the table header does. */
  icon: ReactNode | null;
  domain: BenchmarkDomain | null;
  lowestFirst: boolean;
  read: (row: TableRow) => Reading | null;
  format: (value: number) => string;
  /** The benchmark a column reads and what of it, its score or a resource per task, so a benchmark's columns share one panel; null outside the benchmarks and indexes. */
  of: { benchmark: BenchmarkKey; measure: "score" | TaskMetricColumn["metric"] } | null;
};
type Ranked = { key: string; row: TableRow; reading: Reading };
/** A model the bars can show, whatever efforts the rows hold of it: its link id, its name without an effort, and its best Intelligence. */
type ModelOption = {
  id: string;
  name: string;
  provider: string | null;
  lab: string;
  intelligence: number;
  released: string | null;
};
/** `ranked` holds the lineup and located models with a result, `total` how many of all the rows have one; `models` groups `ranked` by model, in order of each model's best entry, its efforts from the highest down, as the skyline falls. */
type Panel = {
  column: BarColumn;
  ranked: Ranked[];
  models: Ranked[][];
  rankOf: ReadonlyMap<string, number>;
  total: number;
};
type PanelGroup = { key: TableColumnRun["group"]; panels: Panel[] };

const metricColumnsByKey = new Map<string, DashboardMetricColumn>(
  [...costMetricColumns, ...speedMetricColumns, ...dashboardMetricColumns].map((column) => [
    column.key,
    column,
  ]),
);

/** `rows` are the table's rows as its filters and search leave them, before its row limit; `columnKeys` are the columns it shows. */
export const LeaderboardBars = memo(function LeaderboardBars({
  rows,
  columnKeys,
  emptyMessage,
  describe,
  onTooltip,
  onTooltipEnd,
}: {
  rows: readonly TableRow[];
  columnKeys: readonly TableColumnKey[];
  emptyMessage: string;
  /** A column's card, whose description and weights each panel shows beneath its title. */
  describe: (key: TableColumnKey) => DashboardColumnTooltip | undefined;
  /** A panel's title opens its column's card as the table's header does, and a click opens it at once. */
  onTooltip: HeaderTooltipHandler<TableColumnKey>;
  onTooltipEnd: () => void;
}) {
  const documents = useMemo(() => rows.map((row) => modelSearchDocument(row, row.model)), [rows]);
  const [find, setFind] = useChartFind("leaderboard-find", documents, suggestion, linkId);
  const matches = useMemo(
    () => chartFindMatches(find, documents, suggestion, (row) => modelVariantKey(row.model)),
    [find, documents],
  );
  const located = useMemo(
    () => rows.filter((row) => find.located.has(modelVariantKey(row.model))),
    [rows, find.located],
  );
  const options = useMemo(() => modelOptions(rows), [rows]);
  const lineup = useMemo(() => {
    const keys = lineupKeys(rows);
    return new Set(
      rows
        .filter((row) => keys.has(modelVariantKey(row.model)))
        .flatMap((row) => modelLinkName(row.model) ?? []),
    );
  }, [rows]);
  // The lineup stands until the reader ticks or unticks a model; a chosen model brings every effort the rows hold of it.
  const [chosen, setChosen] = useUrlState("table-models");
  const optionIds = useMemo(() => new Set(options.map(({ id }) => id)), [options]);
  // Chosen models the global filters hide stay chosen but out of the panels and the count, and return when the filters admit them again.
  const hiddenIds = Array.isArray(chosen) ? chosen.filter((id) => !optionIds.has(id)) : [];
  const shownIds = useMemo(
    (): ReadonlySet<string> =>
      chosen == null
        ? lineup
        : chosen === "all"
          ? optionIds
          : new Set(chosen.filter((id) => optionIds.has(id))),
    [chosen, lineup, optionIds],
  );
  const choose = (ids: ReadonlySet<string>) =>
    setChosen(
      ids.size === lineup.size && [...ids].every((id) => lineup.has(id))
        ? null
        : ids.size === options.length
          ? "all"
          : [...options.filter(({ id }) => ids.has(id)).map(({ id }) => id), ...hiddenIds],
    );
  const panels = useMemo(() => {
    const shown = new Set(
      [
        ...rows.filter((row) => {
          const name = modelLinkName(row.model);
          return name != null && shownIds.has(name);
        }),
        ...located,
      ].map((row) => modelVariantKey(row.model)),
    );
    // A benchmark brings every measure it reports, whatever columns the table shows, so its panel's tabs are whole; the shown columns pick the tab it opens on.
    const keys = columnKeys.flatMap((key) => {
      const benchmark = columnBenchmark(key);
      return benchmark == null ? [key] : benchmarkColumnKeys(benchmark);
    });
    return barPanels(rows, [...new Set(keys)], shown);
  }, [rows, columnKeys, shownIds, located]);
  const [pointed, setPointed] = useState<string | null>(null);
  // A click pins the model it picks, as Pareto pins a star, so it stays lit in every panel once the pointer leaves; picking the pinned model again, as a double click does, opens its sheet, and a click among the panels but off their plots, such as on a header, lets the pin go.
  const [pinned, setPinned] = useState<string | null>(null);
  const lit = pointed ?? pinned;
  const pick = (row: TableRow) => {
    const key = modelVariantKey(row.model);
    if (key === pinned) openModelSheet(row.model);
    else setPinned(key);
  };
  const quiet = (key: string) => (lit != null ? lit !== key : matches != null && !matches.has(key));
  // The still star images need WebGL, so they are drawn once the page runs in a browser.
  const [starsReady, setStarsReady] = useState(false);
  useEffect(() => setStarsReady(true), []);

  const groups = useMemo(() => panelGroups(panels), [panels]);
  // The first group stands for no choice, so its link stays bare.
  const [groupKey, setGroupKey] = useUrlState("table-group");
  const group = groups.find(({ key }) => key === groupKey) ?? groups[0];

  const gridRef = useRef<HTMLDivElement>(null);
  const [gridWidth, setGridWidth] = useState(0);
  useEffect(() => {
    const grid = gridRef.current!;
    const measure = () => setGridWidth(grid.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);
  // Pointing at a bar re-renders every panel, so the cards are built once per group and rows.
  const stacks = useMemo(
    () => panelStacks(group?.panels ?? [], new Set(columnKeys), describe),
    [group, columnKeys, describe],
  );
  const panelMinWidth = Math.max(PANEL_MIN_WIDTH, ...(group?.panels.map(leastWidth) ?? []));
  const columns = Math.min(
    group?.panels.length ?? 1,
    Math.max(1, Math.floor((gridWidth + GRID_GAP) / (panelMinWidth + GRID_GAP))),
  );
  const panelWidth = Math.floor((gridWidth - GRID_GAP * (columns - 1)) / columns);
  // At rest the readout names the model found last, else the first panel's leader.
  const readoutKey = lit ?? lastLocated(find.located) ?? panels[0]?.ranked[0]?.key ?? null;
  const readoutRow =
    readoutKey == null ? null : rows.find((row) => modelVariantKey(row.model) === readoutKey);

  return (
    <div className={styles.bars}>
      <div className={graphs.figureTop}>
        <div className={graphs.axisControl}>
          <ChartReadout
            label="Bars details"
            entry={readoutRow == null ? null : readoutEntry(readoutRow)}
          />
          <ChartFind
            label="Place models in every panel"
            find={find}
            documents={documents}
            describe={suggestion}
            onChange={setFind}
            nothingFound={() => NOTHING_FOUND}
          />
        </div>
      </div>
      <div className={styles.groups}>
        {groups.length > 1 ? (
          <GraphToggle
            legend="Column group"
            options={groups.map(({ key, panels }) => ({
              key,
              label: TABLE_COLUMN_GROUP_LABELS[key],
              title: `${panels.length} ${panels.length === 1 ? "column" : "columns"}`,
            }))}
            selectedKey={group!.key}
            onSelect={(key) => setGroupKey(key === groups[0]!.key ? null : key)}
          />
        ) : null}
        {group?.panels.some(({ ranked }) => mixesEfforts(ranked)) ? (
          <span className={styles.shades}>
            <ShadeLegend falling />
          </span>
        ) : null}
        <ModelSelect
          options={options}
          shown={shownIds}
          lineup={chosen == null}
          onChoose={choose}
          onChooseAll={() => setChosen(shownIds.size === options.length ? [] : "all")}
          onChooseLineup={() => setChosen(null)}
        />
      </div>
      <div
        className={styles.grid}
        ref={gridRef}
        style={{ "--columns": columns, "--gap": `${GRID_GAP}px` } as CSSProperties}
        onPointerLeave={() => setPointed(null)}
        onClick={() => setPinned(null)}
      >
        {group == null ? (
          <p className={styles.empty}>
            {rows.length === 0
              ? emptyMessage
              : shownIds.size === 0 && located.length === 0
                ? hiddenIds.length > 0
                  ? "The filters hide every chosen model"
                  : "No models chosen"
                : "No column to draw"}
          </p>
        ) : gridWidth === 0 ? null : (
          stacks.map((stack) => (
            <BarPanel
              key={`${stack.key}:${stack.opens}`}
              stack={stack}
              width={panelWidth}
              located={located}
              lit={lit}
              starsReady={starsReady}
              quiet={quiet}
              onPoint={setPointed}
              onPick={pick}
              onTooltip={onTooltip}
              onTooltipEnd={onTooltipEnd}
            />
          ))
        )}
      </div>
    </div>
  );
});

/** The bars' model choice at the end of the column-group row, as Timeline's organization choice sits on its top edge: the lineup comes ticked, and every model, or the lineup again, is one row away. */
function ModelSelect({
  options,
  shown,
  lineup,
  onChoose,
  onChooseAll,
  onChooseLineup,
}: {
  options: readonly ModelOption[];
  shown: ReadonlySet<string>;
  lineup: boolean;
  onChoose: (ids: ReadonlySet<string>) => void;
  onChooseAll: () => void;
  onChooseLineup: () => void;
}) {
  const root = useRef<HTMLDetailsElement>(null);
  useDismissibleDetails(root);
  // The list mounts on each opening, so it leads with what is chosen then and holds still while the reader ticks.
  const [open, setOpen] = useState(false);
  const all = shown.size === options.length;
  return (
    <details
      ref={root}
      className={`${checklist.picker} ${styles.models}`}
      aria-label="Bars models"
      data-capture-exclude
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="selection-choice">
        <span>Models · {shown.size}</span>
      </summary>
      <div className={`${checklist.menu} ${styles.modelsMenu}`}>
        {open ? (
          <Checklist
            items={options}
            itemKey={(option) => option.id}
            name={{ label: "Model", sort: "ascending", text: (option) => option.name }}
            columns={[
              {
                key: "lab",
                label: "Lab",
                sort: "ascending",
                value: (option) => option.lab,
                text: (option) => option.lab,
                logo: (option) => providerLogo(option.provider),
              },
              {
                key: "intelligence",
                label: "Intel",
                sort: "descending",
                value: (option) => option.intelligence,
                text: (option) => formatScore(option.intelligence),
              },
              {
                key: "released",
                label: "Released",
                sort: "descending",
                value: (option) => (option.released == null ? null : Date.parse(option.released)),
                text: (option) => option.released?.slice(0, 10) ?? "-",
              },
            ]}
            initialSort={{ key: "intelligence", direction: "descending" }}
            search={{
              label: "Search models by name or lab",
              placeholder: "Search models or labs",
              context: (option) => option.lab,
            }}
            all={{
              label: "All models",
              checked: all,
              mixed: shown.size > 0 && !all,
              onSelect: onChooseAll,
            }}
            preset={{
              label: "Lineup: each notable lab's current models",
              checked: lineup,
              onSelect: onChooseLineup,
            }}
            empty="No matching models"
            checked={(option) => shown.has(option.id)}
            onToggle={(option, picked) => {
              const next = new Set(shown);
              if (picked) next.add(option.id);
              else next.delete(option.id);
              onChoose(next);
            }}
            checkedFirst
          />
        ) : null}
      </div>
    </details>
  );
}

/** One panel: its caption, with a tab for each measure a benchmark's panel reads, then the chosen measure's skyline. */
function BarPanel({
  stack,
  width,
  located,
  lit,
  starsReady,
  quiet,
  onPoint,
  onPick,
  onTooltip,
  onTooltipEnd,
}: {
  stack: PanelStack;
  width: number;
  located: readonly TableRow[];
  lit: string | null;
  starsReady: boolean;
  quiet: (key: string) => boolean;
  onPoint: (key: string | null) => void;
  onPick: (row: TableRow) => void;
  onTooltip: HeaderTooltipHandler<TableColumnKey>;
  onTooltipEnd: () => void;
}) {
  const { title, tabs } = stack;
  // A tab whose measure no shown model has any more, after a filter or model choice, falls back to the first.
  const [tabKey, setTabKey] = useState(stack.opens);
  const { panel, card, label } = tabs.find((tab) => tab.panel.column.key === tabKey) ?? tabs[0]!;
  const { column, ranked, total } = panel;
  return (
    <figure className={styles.panel}>
      <figcaption className={styles.caption}>
        <div className={styles.head}>
          <button
            type="button"
            className={styles.label}
            onMouseEnter={(event) => onTooltip(event, column.key)}
            onFocus={(event) => onTooltip(event, column.key)}
            onClick={(event) => onTooltip(event, column.key)}
            onMouseLeave={onTooltipEnd}
            onBlur={onTooltipEnd}
          >
            {column.icon}
            {title}
          </button>
          {column.domain == null ? null : <DomainChip domain={column.domain} />}
          <span className={styles.note}>
            {`${column.lowestFirst ? "lowest first · " : ""}${ranked.length} of ${total}`}
          </span>
        </div>
        {tabs.length > 1 ? (
          <GraphToggle
            legend={`${title} measure`}
            options={tabs.map((tab) => ({ key: tab.panel.column.key, label: tab.label }))}
            selectedKey={column.key}
            onSelect={setTabKey}
          />
        ) : null}
        {card == null ? null : <ColumnAbout card={card} />}
      </figcaption>
      {/* A new tab draws its skyline afresh, so its bars rise as a group's do. */}
      <Skyline
        key={column.key}
        panel={panel}
        title={tabs.length > 1 ? `${title}, ${label}` : title}
        width={width}
        located={located}
        lit={lit}
        starsReady={starsReady}
        quiet={quiet}
        onPoint={onPoint}
        onPick={onPick}
      />
    </figure>
  );
}

/** Each benchmark's columns as one panel, its score and every resource it reports as tabs, opening on the first the table shows, as on Cost under the cost preset, and every other column as a panel of its own, titled by its full name, the benchmark's or its card's, since outside the table there is room for it; a card title loses the arrow that marks a lower-is-better column, which the panel's "lowest first" says: "Blended price ↓" → "Blended price". Two tabs reading one measure, such as Terminal-Bench's cost as two sources report it, take their card's source after it. */
function panelStacks(
  panels: readonly Panel[],
  shown: ReadonlySet<TableColumnKey>,
  describe: (key: TableColumnKey) => DashboardColumnTooltip | undefined,
) {
  const stacks: Panel[][] = [];
  for (const panel of panels) {
    const last = stacks.at(-1);
    const benchmark = panel.column.of?.benchmark;
    if (benchmark != null && last?.[0]!.column.of?.benchmark === benchmark) last.push(panel);
    else stacks.push([panel]);
  }
  return stacks.map((stack) => {
    const { column } = stack[0]!;
    const tabs = stack.map((panel) => ({
      panel,
      card: describe(panel.column.key),
      measure: panel.column.of == null ? panel.column.label : MEASURES[panel.column.of.measure],
    }));
    const shared = (measure: string) => tabs.filter((tab) => tab.measure === measure).length > 1;
    return {
      key: column.key,
      opens: (stack.find((panel) => shown.has(panel.column.key)) ?? stack[0]!).column.key,
      title:
        column.of == null
          ? (tabs[0]!.card?.title.replace(/ ↓$/, "") ?? column.label)
          : BENCHMARK_CATALOG[column.of.benchmark].presentation.label,
      tabs: tabs.map(({ panel, card, measure }) => {
        const source = card?.rows?.find(([label]) => label === "Source")?.[1];
        return {
          panel,
          card,
          label: shared(measure) && source != null ? `${measure} · ${source}` : measure,
        };
      }),
    };
  });
}

type PanelStack = ReturnType<typeof panelStacks>[number];

/** A panel's column in place, as its card opens: the card's description, then what weighs into the column: a score's domains, a benchmark's split between the capability scores and its domains, or the benchmarks a ratio counts. */
function ColumnAbout({ card }: { card: DashboardColumnTooltip }) {
  const facts = card.benchmark;
  const split = facts?.weights;
  return (
    <div className={styles.about}>
      <p className={styles.body}>{card.body}</p>
      {card.weights != null ? (
        <div className={styles.weights}>
          {card.weights.unit === "count" ? (
            <span className={styles.counted}>{card.weights.caption}</span>
          ) : null}
          <ColumnWeightsLegend weights={card.weights} />
        </div>
      ) : facts != null ? (
        <div className={styles.weights}>
          {split == null || split.intelligence + split.agentic === 0 ? null : (
            <ul className="column-weights-legend">
              {CAPABILITIES.flatMap(({ key, name }) =>
                split[key] === 0
                  ? []
                  : [
                      <li
                        key={key}
                        style={{ "--tile-tone": `var(--capability-${key})` } as CSSProperties}
                      >
                        <span>{name}</span>
                        <span>{formatWeight(split[key])}</span>
                      </li>,
                    ],
              )}
            </ul>
          )}
          {facts.domains.length === 0 ? null : <DomainShareLegend domains={facts.domains} />}
        </div>
      ) : null}
    </div>
  );
}

/** Every ranked model in rank order as bars rising from zero to their stars, one per listed effort shaded as the Effort chart shades them, its lab's logo and name beneath, over a dashed line at the median; pointing at a bar or a model's name lights it, and the lit and located models are named above the bars with their place, or the leader when none is. */
function Skyline({
  panel,
  title,
  width,
  located,
  lit,
  starsReady,
  quiet,
  onPoint,
  onPick,
}: {
  panel: Panel;
  title: string;
  width: number;
  located: readonly TableRow[];
  lit: string | null;
  starsReady: boolean;
  quiet: (key: string) => boolean;
  onPoint: (key: string | null) => void;
  onPick: (row: TableRow) => void;
}) {
  const { column, ranked, models, rankOf } = panel;
  const id = useId();
  const largest = Math.max(...ranked.map(({ reading }) => reading.amount));
  // A meter keeps its 0–100 place, as in its table cell; a bare amount rises on a square root from zero to the panel's largest, so small amounts stay apart.
  const reach = (reading: Reading) =>
    reading.meter != null
      ? reading.meter / 100
      : largest > 0
        ? Math.sqrt(reading.amount / largest)
        : 0;
  const least = leastWidth(panel);
  const plotWidth = Math.max(width, least);
  // Each model's slot fits its own efforts, and room beyond the least widens every slot alike.
  const widen = (plotWidth - NAMES.inset) / (least - NAMES.inset);
  let edge = NAMES.inset;
  const centres = models.map(({ length }) => {
    const slot = leastSlot(length) * widen;
    edge += slot;
    return edge - slot / 2;
  });
  const shaded = mixesEfforts(ranked);
  const base = SKYLINE.top + SKYLINE.rise;
  const nameTop = base + SKYLINE.logoGap + SKYLINE.logo + NAMES.gap;
  const height = nameTop + NAMES.room;
  const placed = models.flatMap((efforts, index) =>
    efforts.map((entry, effort) => ({
      ...entry,
      rank: rankOf.get(entry.key)!,
      x: centres[index]! + (effort - (efforts.length - 1) / 2) * BAR.step,
      top: base - reach(entry.reading) * SKYLINE.rise,
    })),
  );
  // The median of the panel's readings, as Pareto marks its medians; a panel of one or two has none worth drawing.
  const order = ranked.map(({ reading }) => reading).sort((a, b) => reach(a) - reach(b));
  const low = order[Math.floor((order.length - 1) / 2)]!;
  const high = order[Math.floor(order.length / 2)]!;
  const median =
    ranked.length < 3
      ? null
      : {
          y: base - ((reach(low) + reach(high)) / 2) * SKYLINE.rise,
          value: column.format((low.amount + high.amount) / 2),
        };
  const shown = new Set([
    ...(lit == null ? [] : [lit]),
    ...located.map((row) => modelVariantKey(row.model)),
  ]);
  const named = placed.some(({ key }) => shown.has(key))
    ? placed.filter(({ key }) => shown.has(key))
    : placed.filter(({ rank }) => rank === 1);
  // Only a bar, its star included, or a model's name and logo take the pointer, so the sky between them lights nothing; a click there lets a pin go, as one off the plots does.
  const target = (entry: Ranked) => ({
    className: styles.target,
    onPointerEnter: () => onPoint(entry.key),
    onPointerLeave: () => onPoint(null),
    onClick: (event: MouseEvent) => {
      // The click picks a model here, so the region's let-go never sees it.
      event.stopPropagation();
      onPick(entry.row);
    },
  });
  return (
    <div className={styles.scroll}>
      <svg
        className={styles.plot}
        viewBox={`0 0 ${plotWidth} ${height}`}
        width={plotWidth}
        height={height}
        role="img"
        aria-label={`${title}: ${ranked.map(({ row, reading }) => `${modelName(row.model)} ${reading.text}`).join(", ")}`}
      >
        <line className={graphs.rowRule} x1={0} x2={plotWidth} y1={base} y2={base} />
        {median == null ? null : (
          <>
            <line className={graphs.medianAxis} x1={0} x2={plotWidth} y1={median.y} y2={median.y} />
            {/* The reading sits on its line in the gutter before the first bar, as the Effort chart reads its median on its axis, so no bar ever stands behind it; two lines keep a long value such as $0.126 within the gutter. */}
            <text
              className={graphs.medianLabel}
              x={NAMES.inset - MEDIAN_GAP}
              y={median.y - 4}
              textAnchor="end"
            >
              <tspan x={NAMES.inset - MEDIAN_GAP} dy="-1.15em">
                MED
              </tspan>
              <tspan x={NAMES.inset - MEDIAN_GAP} dy="1.15em">
                {median.value}
              </tspan>
            </text>
          </>
        )}
        {placed.map(({ key, row, reading, rank, x, top }, index) => {
          const lab = providerChartColor(row.model.provider);
          const color = shaded ? shadeFill(lab, row.model.reasoning_effort) : lab;
          return (
            <g key={key} opacity={quiet(key) ? QUIET : 1}>
              <linearGradient id={`${id}-${index}`} x1={0} y1={1} x2={0} y2={0}>
                <stop offset={0} style={{ stopColor: color }} stopOpacity={BAR.foot} />
                <stop
                  offset={1}
                  style={{ stopColor: color }}
                  stopOpacity={reading.estimated ? BAR.top * MUTED_STAR_GLOW : BAR.top}
                />
              </linearGradient>
              <rect
                x={x - BAR.width / 2}
                y={top}
                width={BAR.width}
                height={base - top}
                rx={BAR.width / 2}
                fill={`url(#${id}-${index})`}
                className={styles.bar}
              />
              {/* The star rides up its bar as the bar rises, so a skyline arrives whole rather than its stars waiting at the top. */}
              <g className={styles.rider} style={{ "--drop": `${base - top}px` } as CSSProperties}>
                <Star
                  x={x}
                  y={top}
                  row={row}
                  reading={reading}
                  role={rank === 1 ? "frontier" : "star"}
                  starsReady={starsReady}
                />
              </g>
            </g>
          );
        })}
        {models.map((efforts, index) => {
          const { model } = efforts[0]!.row;
          const logo = providerLogo(model.provider);
          const x = centres[index]!;
          return (
            // A name points at the model's best entry in this panel.
            <g
              key={canonicalModelKey(model)}
              opacity={efforts.every(({ key }) => quiet(key)) ? QUIET : 1}
              {...target(
                efforts.reduce((best, entry) =>
                  rankOf.get(entry.key)! < rankOf.get(best.key)! ? entry : best,
                ),
              )}
            >
              <text
                className={styles.tick}
                transform={`translate(${x + 3} ${nameTop}) rotate(-45)`}
                textAnchor="end"
                dominantBaseline="central"
              >
                {clipped(modelName({ ...model, reasoning_effort: null }), NAMES.characters)}
              </text>
              {logo ? (
                <image
                  href={logo}
                  x={x - SKYLINE.logo / 2}
                  y={base + SKYLINE.logoGap}
                  width={SKYLINE.logo}
                  height={SKYLINE.logo}
                />
              ) : null}
            </g>
          );
        })}
        {placed.map((entry) => (
          <rect
            key={entry.key}
            x={entry.x - BAR.step / 2}
            y={entry.top - BAR.step / 2}
            width={BAR.step}
            height={base - entry.top + BAR.step / 2}
            fill="transparent"
            {...target(entry)}
          />
        ))}
        {named.map(({ key, row, reading, rank, x }) => (
          <text
            key={key}
            className={reading.estimated ? `${styles.name} ${styles.estimated}` : styles.name}
            x={x}
            y={SKYLINE.label}
            textAnchor={x < plotWidth * 0.15 ? "start" : x > plotWidth * 0.85 ? "end" : "middle"}
          >
            {modelName(row.model)}
            <tspan className={styles.value} dx={6}>
              {reading.text}
            </tspan>
            {shown.has(key) ? (
              <tspan className={styles.place} dx={6}>
                {formatOrdinal(rank)}
              </tspan>
            ) : null}
          </text>
        ))}
      </svg>
    </div>
  );
}

/** A model's still star at its reading, dimmed where scoring estimated it, or the plain mark where WebGL has not drawn the star images. */
function Star({
  x,
  y,
  row,
  reading,
  role,
  starsReady,
}: {
  x: number;
  y: number;
  row: TableRow;
  reading: Reading;
  role: SkyStarRole;
  starsReady: boolean;
}) {
  const image = starsReady ? stillStarImage(providerChartColor(row.model.provider), role) : null;
  if (image == null) return <StarMark cx={x} cy={y} provider={row.model.provider} />;
  const span = stillStarSpan(role);
  return (
    <image
      href={image}
      x={x - span / 2}
      y={y - span / 2}
      width={span}
      height={span}
      opacity={reading.estimated ? MUTED_STAR_GLOW : 1}
      pointerEvents="none"
    />
  );
}

/** Each column in `columnKeys` that a panel can draw, ranking the `shown` rows in the column's own sort, with the rows it holds no value for left out; a column none of them has a value for draws no panel. */
function barPanels(
  rows: readonly TableRow[],
  columnKeys: readonly TableColumnKey[],
  shown: ReadonlySet<string>,
): Panel[] {
  return columnKeys.flatMap((key) => {
    const column = barColumn(key);
    if (column == null) return [];
    const read = sortedRows(rows, {
      key: column.key,
      direction: sorters[column.key].direction,
    }).flatMap((row) => {
      const reading = column.read(row);
      return reading == null ? [] : [{ key: modelVariantKey(row.model), row, reading }];
    });
    const ranked = read.filter(({ key }) => shown.has(key));
    return ranked.length === 0
      ? []
      : [
          {
            column,
            ranked,
            models: modelsOf(ranked),
            rankOf: new Map(ranked.map(({ key }, index) => [key, index + 1])),
            total: read.length,
          },
        ];
  });
}

/** The narrowest a panel's plot draws, giving every model room for its name and its sticks their step; a panel narrower than this scrolls. */
function leastWidth({ models }: Panel): number {
  return NAMES.inset + models.reduce((sum, { length }) => sum + leastSlot(length), 0);
}

function leastSlot(efforts: number): number {
  return Math.max(NAMES.slot, (efforts * BAR.step) / BAR.share);
}

/** Whether `ranked` holds more than one effort, the only case where shades tell its efforts apart. */
function mixesEfforts(ranked: readonly Ranked[]): boolean {
  return new Set(ranked.map(({ row }) => row.model.reasoning_effort)).size > 1;
}

function modelsOf(ranked: readonly Ranked[]): Ranked[][] {
  const models = new Map<string, Ranked[]>();
  for (const entry of ranked) {
    const key = canonicalModelKey(entry.row.model);
    models.set(key, [...(models.get(key) ?? []), entry]);
  }
  return [...models.values()].map((efforts) =>
    efforts.sort(
      (left, right) =>
        reasoningEffortRank(right.row.model.reasoning_effort) -
        reasoningEffortRank(left.row.model.reasoning_effort),
    ),
  );
}

/**
 * The models every panel ranks, as Artificial Analysis's charts show each lab's current lineup without hand-picking it: notable labs only, each lab's current series, and in it only the models no sibling at least as new beats on Intelligence at the same price or less, which keeps one model per price tier.
 * A model without a release date belongs to no series and stays out; a model without a price yields to any newer, stronger sibling with one.
 */
function lineupKeys(rows: readonly TableRow[]): ReadonlySet<string> {
  const measured = (row: TableRow) =>
    Object.values(row.model.benchmarks ?? {}).filter((value) => value != null).length;
  const released = (row: TableRow) => Date.parse(row.model.release_date ?? "");
  const price = (row: TableRow) => row.model.cost?.blended_price ?? null;
  const intelligence = (row: TableRow) => row.model.scores.intelligence_score;
  const notable = Math.max(...rows.map(measured)) * NOTABLE_LAB_COVERAGE;
  const labs = new Map<string | null, TableRow[]>();
  for (const row of rows) {
    if (Number.isNaN(released(row))) continue;
    labs.set(row.model.provider, [...(labs.get(row.model.provider) ?? []), row]);
  }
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
  return keys;
}

function modelOptions(rows: readonly TableRow[]): ModelOption[] {
  const byId = new Map<string, ModelOption>();
  for (const row of rows) {
    const id = modelLinkName(row.model);
    if (id == null) continue;
    const intelligence = row.model.scores.intelligence_score;
    const known = byId.get(id);
    if (known != null && known.intelligence >= intelligence) continue;
    byId.set(id, {
      id,
      name: modelName({ ...row.model, reasoning_effort: null }),
      provider: row.model.provider,
      lab: providerDisplayName(row.model.provider),
      intelligence,
      released: row.model.release_date ?? null,
    });
  }
  return [...byId.values()];
}

/** The panels split by the table's column groups, which the view shows one at a time. */
function panelGroups(panels: readonly Panel[]): PanelGroup[] {
  const runs = tableColumnRuns(panels.map(({ column }) => column.key));
  return runs.map((run, index) => ({
    key: run.group,
    panels: panels.slice(run.first, runs[index + 1]?.first ?? panels.length),
  }));
}

/** How a panel reads a column; none for a column without a score, result, or amount to rank, such as the model's name, its release, its open weights, or a community index's places. */
function barColumn(key: TableColumnKey): BarColumn | null {
  if (key === "evidenceSupport" || key === "change") return null;
  const lowestFirst = sorters[key].direction === "ascending";
  if (key === "intelligence" || key === "agentic" || key === "speed" || key === "value") {
    const score = scoreColumnsByKey[key];
    return {
      key,
      label: score.name,
      icon: score.icon,
      domain: null,
      lowestFirst,
      read: (row) => {
        const value = score.score(row.model);
        return value == null
          ? null
          : { text: formatScore(value), meter: value, amount: value, estimated: false };
      },
      format: formatScore,
      of: null,
    };
  }
  const ratio = resourceRatioColumns.find((candidate) => candidate.key === key);
  if (ratio != null) {
    return {
      key: ratio.key,
      label: ratio.name,
      icon: null,
      domain: null,
      lowestFirst,
      read: (row) =>
        amountReading(row.resourceRatios[ratio.kind].ratio, false, formatResourceRatio),
      format: formatResourceRatio,
      of: null,
    };
  }
  if (key === "context") {
    return {
      key,
      label: "Context",
      icon: null,
      domain: null,
      lowestFirst,
      read: (row) => amountReading(contextWindowValue(row.model), false, formatContext),
      format: formatContext,
      of: null,
    };
  }
  const column = metricColumnsByKey.get(key);
  if (column == null) return null;
  if ("benchmark" in column) {
    return {
      key: column.key,
      label: column.label,
      icon: null,
      domain: domainShares(column.benchmark)[0]?.domain ?? null,
      lowestFirst,
      read: (row) => {
        const result = benchmarkCellResult(row, column);
        return result == null
          ? null
          : {
              text: formatDashboardMetric(result.value, column),
              meter: result.meter,
              amount: result.value,
              estimated: result.estimated,
            };
      },
      format: (value) => formatDashboardMetric(value, column),
      of: { benchmark: column.benchmark, measure: "score" },
    };
  }
  if (!isAmountColumn(column)) return null;
  const format = (value: number) => formatDashboardMetric(value, column);
  const benchmark = columnBenchmark(column.key);
  return {
    key: column.key,
    label: column.label,
    icon: null,
    domain: benchmark == null ? null : (domainShares(benchmark)[0]?.domain ?? null),
    lowestFirst,
    read: (row) => {
      const measured = dashboardMetricValue(row.model, column);
      const amount =
        typeof measured === "number" ? measured : estimatedMetricValue(row.model, column);
      return amountReading(amount, typeof measured !== "number", format);
    },
    format,
    of:
      benchmark != null && "benchmarkGroup" in column
        ? { benchmark, measure: column.metric }
        : null,
  };
}

function amountReading(
  amount: number | null | undefined,
  estimated: boolean,
  format: (value: number) => string,
): Reading | null {
  return amount == null || !Number.isFinite(amount)
    ? null
    : { text: format(amount), meter: null, amount, estimated };
}

/** The readout names a model and its lab only: each panel already gives the model's place beside its value. */
function readoutEntry(row: TableRow): ReadoutEntry {
  return {
    name: modelName(row.model),
    logo: providerLogo(row.model.provider),
    facts: [providerDisplayName(row.model.provider)],
    open: () => openModelSheet(row.model),
  };
}

function suggestion(row: TableRow): ModelSuggestionRow {
  return {
    key: modelVariantKey(row.model),
    name: modelName(row.model),
    provider: row.model.provider,
    logo: providerLogo(row.model.provider),
    intelligence: row.model.scores.intelligence_score,
  };
}

function linkId(row: TableRow): string | null {
  return row.model.id;
}

function clipped(name: string, characters: number): string {
  return name.length > characters ? `${name.slice(0, characters - 1)}…` : name;
}
