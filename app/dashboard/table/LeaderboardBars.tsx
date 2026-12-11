"use client";

/** The leaderboard drawn as bars: each column the table shows with a score, result, or amount becomes a panel, a benchmark's score and every resource it reports one panel with a tab for each, titled and explained as the column's card explains it, ranking the models the reader chooses, by default a lineup of each lab's current models as Artificial Analysis's charts preselect them, with any model the find field locates ranked among them, best first as ranked rows, each model's star at the end of a line lit toward it on an axis cut to the panel's range, a model's listed efforts each a row of its own; the panels pack into two lanes where they fit, each joining the shorter lane, one column group at a time, and pointing at a model lights it in every panel. */

import {
  type CSSProperties,
  memo,
  type ReactNode,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { BenchmarkDomain, BenchmarkKey } from "../../../src/model-atlas/benchmarks/catalog";
import { BENCHMARK_CATALOG } from "../../../src/model-atlas/benchmarks/registry";
import { modelVariantKey } from "../../../src/model-atlas/stats/model-variants";
import { DomainChip, domainShares } from "../../shared/DomainShares";
import { formatResourceRatio } from "../../shared/resource-ratio-display";
import { DomainShareLegend } from "../../shared/ShareBar";
import { NOTHING_FOUND } from "../graphs/chart-data";
import { ChartFind, chartFindMatches, lastLocated, useChartFind } from "../graphs/ChartFind";
import { ChartReadout, type ReadoutEntry } from "../graphs/ChartReadout";
import { GraphToggle } from "../graphs/GraphToggle";
import { pickHandlers, starGuide, XAxisGuides } from "../graphs/plot/Interaction";
import { StarMark, XAxisTicks } from "../graphs/plot/Primitives";
import { clippedName, TRAIL, valueBox } from "../graphs/plot/RowChart";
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
import { formatContext, formatDashboardMetric, formatScore } from "./format";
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

// Panels pack into two lanes where each keeps this width; narrower, one lane holds them all.
const PANEL_MIN_WIDTH = 560;
const GRID_GAP = 28;
// A row gives its place, its lab's logo, and its name, the left `rank + logo + name` with `gap` between, and its value `value` at the right, `valueGap` past its star; `foot` holds the axis's labels, as every row chart's margin does. In a narrow panel the name column gives way from `name` to `nameLeast`, clipping names at `character` pixels a character, so the axis keeps `span` for close readings to stand apart; a panel narrower still scrolls sideways.
const ROW = {
  height: 17,
  top: 30,
  rank: 26,
  gap: 8,
  logo: 14,
  name: 172,
  nameLeast: 80,
  character: 6.6,
  value: 70,
  valueGap: 12,
  span: 120,
  foot: 30,
};
// Where a row's name starts, after its place and its lab's logo.
const NAME_X = ROW.rank + ROW.gap + ROW.logo + ROW.gap;
// A lit model a panel holds no result for is named with this after it.
const MISSING = " has no result";
// An axis labels a gridline for about every this many pixels of its span, so a narrow panel's labels never touch.
const AXIS_LABEL = 44;
// A panel's caption over its rows, about its title, description, and weights, and the tabs a benchmark's panel adds, for packing panels before they lay out.
const CAPTION = { height: 100, tabs: 32 };
// A lab is in the lineup when its best-measured model has results on at least this share of what the best-measured model of any lab has: sources benchmark broadly the labs people follow.
const NOTABLE_LAB_COVERAGE = 1 / 3;
// A lab's current series is what it released within this many days of its newest model; a longer window brings back the cheaper lines a new generation replaced, such as Gemini 3.8 Flash beside Gemini 4.
const CURRENT_SERIES_DAYS = 75;
const DAY_MS = 86_400_000;
// A benchmark panel's tabs in the order they sit, each named for what it reads.
const MEASURES: Record<NonNullable<BarColumn["of"]>["measure"], string> = {
  score: "Score",
  cost: "Cost",
  seconds: "Time",
  tokens: "Tokens",
  output_tokens: "Output tokens",
};

/** What a panel reads from a row: the text its table cell prints, the amount it shows, and whether scoring estimated it. */
type Reading = { text: string; amount: number; estimated: boolean };
type BarColumn = {
  key: SortKey;
  label: string;
  /** The score's mark, which a score column's panel carries as the table header does. */
  icon: ReactNode | null;
  domain: BenchmarkDomain | null;
  lowestFirst: boolean;
  read: (row: TableRow) => Reading | null;
  format: (value: number) => string;
  /** The amount a column measures against, drawn as a stronger gridline: 1× of a relative ratio, the benchmark median's spend; null for a column without one. */
  reference: number | null;
  /** How its axis places amounts: on a score's or a benchmark result's own linear scale, which the table's meter only rescales to the population's range; on a log scale, as the table's ratio bars draw one, so a panel spanning a hundredfold spreads evenly; or on a log scale with the clock's round values, for seconds shown in minutes and hours. */
  scale: "linear" | "log" | "clock";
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
/** `ranked` holds the lineup and located models with a result, best first; `total` how many of all the rows have one. */
type Panel = {
  column: BarColumn;
  ranked: Ranked[];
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
  // A click pins the model it picks, as Pareto pins a star, so it stays lit in every panel once the pointer leaves; picking the pinned model again, as a double click does, opens its sheet.
  const [pinned, setPinned] = useState<string | null>(null);
  const lit = pointed ?? pinned;
  // Kept stable between pins, so a memoized row redraws only when its own look changes.
  const pick = useCallback(
    (row: TableRow) => {
      const key = modelVariantKey(row.model);
      if (key === pinned) openModelSheet(row.model);
      else setPinned(key);
    },
    [pinned],
  );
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
    // The content box's fractional width, not `clientWidth`, which rounds up as often as down and so can draw a panel half a pixel wider than its column, which then scrolls.
    const observer = new ResizeObserver(([entry]) => setGridWidth(entry!.contentRect.width));
    observer.observe(gridRef.current!);
    return () => observer.disconnect();
  }, []);
  // Pointing at a bar re-renders every panel, so the cards are built once per group and rows.
  const stacks = useMemo(
    () => panelStacks(group?.panels ?? [], new Set(columnKeys), describe),
    [group, columnKeys, describe],
  );
  const columns = Math.min(
    group?.panels.length ?? 1,
    Math.max(1, Math.floor((gridWidth + GRID_GAP) / (PANEL_MIN_WIDTH + GRID_GAP))),
  );
  const panelWidth = Math.floor((gridWidth - GRID_GAP * (columns - 1)) / columns);
  // A group's first two lines of panels, about a screen, draw their rows at once; the rest follow a line at a time as interruptible transitions, so the drawn panels' entrance keeps its frames while the others build.
  const [later, setLater] = useState({ group: group?.key, lines: 0 });
  const drawn = columns * (2 + (later.group === group?.key ? later.lines : 0));
  useEffect(() => {
    if (gridWidth === 0 || drawn >= stacks.length) return;
    startTransition(() =>
      setLater((current) => ({
        group: group?.key,
        lines: current.group === group?.key ? current.lines + 1 : 1,
      })),
    );
  }, [gridWidth, drawn, stacks.length, group?.key]);
  const litRow = lit == null ? null : rows.find((row) => modelVariantKey(row.model) === lit);
  const litName = litRow == null ? null : modelName(litRow.model);
  const lanes = useMemo(() => packLanes(stacks, columns), [stacks, columns]);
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
        // A lit model, or else the find field's matches, dims every other row through the style sheet, so lighting one redraws only its own rows.
        data-lit={lit != null || undefined}
        data-matching={matches != null || undefined}
        onPointerLeave={() => setPointed(null)}
        // A click on empty sky lets the pin go; one on a control, such as a panel's measure tabs, only works that control.
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("button") == null)
            setPinned(null);
        }}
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
          lanes.map((lane, laneIndex) => (
            <div key={laneIndex} className={styles.lane}>
              {lane.map(({ stack, index }) => (
                <BarPanel
                  key={`${stack.key}:${stack.opens}`}
                  stack={stack}
                  drawn={index < drawn}
                  width={panelWidth}
                  located={located}
                  lit={lit}
                  litName={litName}
                  starsReady={starsReady}
                  matches={matches}
                  onPoint={setPointed}
                  onPick={pick}
                  onTooltip={onTooltip}
                  onTooltipEnd={onTooltipEnd}
                />
              ))}
            </div>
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

/** One panel: its caption, with a tab for each measure a benchmark's panel reads, then the chosen measure's rows, or until `drawn` a space of their height, so the page keeps its length; memoized, so a later line of panels drawing leaves the drawn ones alone. */
const BarPanel = memo(function BarPanel({
  stack,
  drawn,
  width,
  located,
  lit,
  litName,
  starsReady,
  matches,
  onPoint,
  onPick,
  onTooltip,
  onTooltipEnd,
}: {
  stack: PanelStack;
  drawn: boolean;
  width: number;
  located: readonly TableRow[];
  lit: string | null;
  litName: string | null;
  starsReady: boolean;
  matches: ReadonlySet<string> | null;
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
      {/* A new tab draws its rows afresh, so its lines grow as a group's do. */}
      {drawn ? (
        <Rows
          key={column.key}
          panel={panel}
          title={tabs.length > 1 ? `${title}, ${label}` : title}
          width={width}
          located={located}
          lit={lit}
          litName={litName}
          starsReady={starsReady}
          matches={matches}
          onPoint={onPoint}
          onPick={onPick}
        />
      ) : (
        <div style={{ height: ROW.top + ranked.length * ROW.height + ROW.foot }} />
      )}
    </figure>
  );
});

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
  for (const stack of stacks) stack.sort((a, b) => measureRank(a) - measureRank(b));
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

/** A panel's place among its benchmark's tabs; a panel of its own reads no benchmark measure. */
function measureRank({ column }: Panel) {
  return column.of == null ? 0 : Object.keys(MEASURES).indexOf(column.of.measure);
}

type PanelStack = ReturnType<typeof panelStacks>[number];

/** The panels in `count` lanes, each joining the lane its predicted height leaves shortest, so a short panel beside a tall one leaves no gap; `index` keeps a panel's place in the group's order. Heights come from each panel's opening tab and an estimated caption, as panels are placed before they lay out. */
function packLanes(stacks: readonly PanelStack[], count: number) {
  const lanes = Array.from({ length: count }, () => ({
    height: 0,
    panels: [] as { stack: PanelStack; index: number }[],
  }));
  stacks.forEach((stack, index) => {
    const lane = lanes.reduce((shortest, next) =>
      next.height < shortest.height ? next : shortest,
    );
    const opening =
      stack.tabs.find(({ panel }) => panel.column.key === stack.opens) ?? stack.tabs[0]!;
    lane.panels.push({ stack, index });
    lane.height +=
      CAPTION.height +
      (stack.tabs.length > 1 ? CAPTION.tabs : 0) +
      ROW.top +
      opening.panel.ranked.length * ROW.height +
      ROW.foot;
  });
  return lanes.map(({ panels }) => panels);
}

/** A panel's column in place, as its card opens: the card's description, then what weighs into the column: a score's domains, a benchmark's split between the capability scores and its domains, or the benchmarks a ratio counts; memoized, as pointing at a model redraws every panel around it. */
const ColumnAbout = memo(function ColumnAbout({ card }: { card: DashboardColumnTooltip }) {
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
});

/** Every ranked model as a row in rank order, one per listed effort: its place, its lab's logo, and its name, then a line lit toward its star at its reading and the value after it, over gridlines and a dashed line at the median; pointing at a row's star or name, as on Pareto, lights it, and the lit and located models' names brighten. */
function Rows({
  panel,
  title,
  width,
  located,
  lit,
  litName,
  starsReady,
  matches,
  onPoint,
  onPick,
}: {
  panel: Panel;
  title: string;
  width: number;
  located: readonly TableRow[];
  lit: string | null;
  litName: string | null;
  starsReady: boolean;
  matches: ReadonlySet<string> | null;
  onPoint: (key: string | null) => void;
  onPick: (row: TableRow) => void;
}) {
  const { column, ranked } = panel;
  const id = useId();
  const place = (amount: number) => (column.scale === "linear" ? amount : Math.log10(amount));
  const nameWidth = Math.min(
    ROW.name,
    Math.max(ROW.nameLeast, width - NAME_X - ROW.value - ROW.span),
  );
  const characters = Math.floor(nameWidth / ROW.character);
  const plotWidth = Math.max(width, NAME_X + nameWidth + ROW.span + ROW.value);
  // The axis starts a gap past the name column, so a name of wide letters, which can run past its estimated width, stays off the start of its line.
  const start = NAME_X + nameWidth + ROW.gap;
  const span = plotWidth - start - ROW.value;
  // A star's place, not its line's length, reads the value, so the axis starts just below the lowest reading rather than at zero, and close readings pull apart.
  const scale = axisScale(
    ranked.map(({ reading }) => place(reading.amount)),
    column,
    Math.max(2, Math.floor(span / AXIS_LABEL)),
  );
  const across = (place: number) => start + scale.lift(place) * span;
  // A reference outside the axis matches no gridline, so it draws nothing.
  const reference = column.reference == null ? null : place(column.reference);
  const rowY = (index: number) => ROW.top + index * ROW.height + ROW.height / 2;
  const bottom = ROW.top + ranked.length * ROW.height;
  const height = bottom + ROW.foot;
  // The median of the panel's readings, as Pareto marks its medians; a panel of one or two has none worth drawing.
  const order = ranked.map(({ reading }) => reading.amount).sort((a, b) => a - b);
  const middle =
    (order[Math.floor((order.length - 1) / 2)]! + order[Math.floor(order.length / 2)]!) / 2;
  const median =
    ranked.length < 3 ? null : { x: across(place(middle)), value: column.format(middle) };
  // A lit model this panel holds no result for is named where the lit row would be, so the panel's dimming says why.
  const missing = lit != null && !ranked.some(({ key }) => key === lit) ? litName : null;
  // Each row's star at the end of its line: the pointer picks among them, and the lit row's guide passes behind them.
  const stars = ranked.map(({ key, reading }, index) => ({
    key,
    x: across(place(reading.amount)),
    y: rowY(index),
    role: index === 0 ? ("frontier" as const) : ("star" as const),
    glow: reading.estimated ? MUTED_STAR_GLOW : 1,
  }));
  // The lit model's row reads its value on the axis, as every row chart's pointer does, in each panel that holds it.
  const litIndex = ranked.findIndex(({ key }) => key === lit);
  const litEntry = litIndex < 0 ? null : { ...ranked[litIndex]!, star: stars[litIndex]! };
  const guides =
    litEntry == null ? [] : [starGuide(litEntry.star.x, litEntry.star.y, litEntry.reading.text)];
  const named = new Set([
    ...(lit == null ? [] : [lit]),
    ...located.map((row) => modelVariantKey(row.model)),
  ]);
  // Only a panel on screen as it draws plays its rows' entrance: SVG transforms animate on the main thread, so a group's dozens of panels growing at once, most of them out of sight, would stall every frame; the rest draw settled.
  const plot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = plot.current!.getBoundingClientRect();
    if (box.bottom > 0 && box.top < window.innerHeight) plot.current!.dataset.enter = "";
  }, []);
  // Rows of one colour, measured or estimated alike, share a gradient, the row charts' trail spanning each line's own box rather than one gradient per row, since a group draws thousands of rows.
  const lines = new Map<string, { id: string; color: string; estimated: boolean }>();
  const fills = ranked.map(({ row, reading }) => {
    const color = providerChartColor(row.model.provider);
    const name = `${color} ${reading.estimated}`;
    if (!lines.has(name))
      lines.set(name, { id: `${id}-${lines.size}`, color, estimated: reading.estimated });
    return `url(#${lines.get(name)!.id})`;
  });
  return (
    <div className={styles.scroll} ref={plot}>
      <svg
        className={styles.plot}
        viewBox={`0 0 ${plotWidth} ${height}`}
        width={plotWidth}
        height={height}
        role="img"
        aria-label={`${title}: ${ranked.map(({ row, reading }) => `${modelName(row.model)} ${reading.text}`).join(", ")}`}
        {...pickHandlers({
          plot: { left: start, right: plotWidth, top: ROW.top, bottom },
          stars,
          // A row's place, logo, and name pick its star.
          names: ranked.map(({ key, row }, index) => ({
            key,
            left: 0,
            right: NAME_X + clippedName(modelName(row.model), characters).length * ROW.character,
            top: rowY(index) - ROW.height / 2,
            bottom: rowY(index) + ROW.height / 2,
          })),
          onPoint,
          // A click in empty sky goes on to the grid, whose click lets the pin go.
          onPick: (key) => {
            if (key != null) onPick(ranked.find((entry) => entry.key === key)!.row);
          },
        })}
        onPointerLeave={() => onPoint(null)}
      >
        {scale.ticks.map(({ place: tick }) => (
          <line
            key={tick}
            className={
              tick === reference ? `${styles.gridLine} ${styles.reference}` : styles.gridLine
            }
            x1={across(tick)}
            x2={across(tick)}
            y1={ROW.top - 6}
            y2={bottom}
          />
        ))}
        <XAxisTicks
          ticks={scale.ticks.map(({ place: tick }) => tick)}
          xPoint={across}
          y={bottom}
          format={(tick) => scale.ticks.find(({ place: each }) => each === tick)!.label}
          readings={guides.map(({ reading }) => reading)}
          keyPrefix={id}
        />
        {median == null ? null : (
          <>
            <line
              className={graphs.medianAxis}
              x1={median.x}
              x2={median.x}
              y1={ROW.top - 6}
              y2={bottom}
            />
            {/* The scale reads along the bottom and the median at the top, as Pareto reads its axis and its vertical median. */}
            {missing == null ? (
              <text
                className={graphs.medianLabel}
                x={median.x}
                y={ROW.top - 14}
                textAnchor="middle"
              >
                {`MED ${median.value}`}
              </text>
            ) : null}
          </>
        )}
        {/* The note takes the median's reading's line while it shows, so the two never collide. */}
        {missing == null ? null : (
          <text className={`${styles.name} ${styles.lit}`} x={ROW.rank + ROW.gap} y={ROW.top - 14}>
            {`${clippedName(missing, Math.floor((plotWidth - ROW.rank - ROW.gap) / ROW.character) - MISSING.length)}${MISSING}`}
          </text>
        )}
        <defs>
          {[...lines.values()].map((line) => (
            <linearGradient key={line.id} id={line.id}>
              {TRAIL.bar.stops.map(([offset, opacity]) => (
                <stop
                  key={offset}
                  offset={offset}
                  style={{ stopColor: line.color }}
                  stopOpacity={opacity * (line.estimated ? MUTED_STAR_GLOW : 1)}
                />
              ))}
            </linearGradient>
          ))}
        </defs>
        {ranked.map((entry, index) => (
          <RankedRow
            key={entry.key}
            entry={entry}
            rank={index + 1}
            y={rowY(index)}
            start={start}
            end={across(place(entry.reading.amount))}
            characters={characters}
            fill={fills[index]!}
            on={entry.key === lit}
            match={matches?.has(entry.key) === true}
            named={named.has(entry.key)}
            starsReady={starsReady}
          />
        ))}
        {/* As on Pareto, the guide passes behind every star and the lit value, and runs on through the dimmed values. */}
        {litEntry == null ? null : (
          <XAxisGuides
            color={providerChartColor(litEntry.row.model.provider)}
            bottom={bottom}
            stars={stars}
            boxes={[
              valueBox(litEntry.star.x + ROW.valueGap, litEntry.star.y, litEntry.reading.text),
            ]}
            guides={guides}
          />
        )}
      </svg>
    </div>
  );
}

/** One row of a panel, memoized so pointing at a model redraws only the rows it lights or unlights rather than every row of every panel. */
const RankedRow = memo(function RankedRow({
  entry: { row, reading },
  rank,
  y,
  start,
  end,
  characters,
  fill,
  on,
  match,
  named,
  starsReady,
}: {
  entry: Ranked;
  rank: number;
  y: number;
  start: number;
  end: number;
  characters: number;
  fill: string;
  on: boolean;
  match: boolean;
  named: boolean;
  starsReady: boolean;
}) {
  const logo = providerLogo(row.model.provider);
  return (
    <g
      className={[styles.target, on && styles.on, match && styles.match].filter(Boolean).join(" ")}
    >
      <text className={styles.rank} x={ROW.rank} y={y} dy="0.34em" textAnchor="end">
        {rank}
      </text>
      {logo ? (
        <image
          href={logo}
          x={ROW.rank + ROW.gap}
          y={y - ROW.logo / 2}
          width={ROW.logo}
          height={ROW.logo}
        />
      ) : null}
      <text
        className={named ? `${styles.name} ${styles.lit}` : styles.name}
        x={NAME_X}
        y={y}
        dy="0.34em"
      >
        {clippedName(modelName(row.model), characters)}
      </text>
      <rect
        className={styles.line}
        x={start}
        y={y - TRAIL.bar.thickness / 2}
        width={Math.max(0, end - start)}
        height={TRAIL.bar.thickness}
        rx={TRAIL.bar.thickness / 2}
        fill={fill}
      />
      {/* The star rides the line's tip as the line grows, so each row arrives as one piece, and its value follows once it lands. */}
      <g className={styles.rider} style={{ "--run": `${start - end}px` } as CSSProperties}>
        <Star
          x={end}
          y={y}
          row={row}
          reading={reading}
          role={rank === 1 ? "frontier" : "star"}
          starsReady={starsReady}
        />
      </g>
      <text
        className={reading.estimated ? `${styles.value} ${styles.estimated}` : styles.value}
        x={end + ROW.valueGap}
        y={y}
        dy="0.34em"
      >
        {reading.text}
      </text>
    </g>
  );
});

/**
 * The axis a panel's rows share over their `places`, amounts or their logs as the column's scale has them, cut from just below the lowest to the highest so close readings pull apart, with at most `most` gridlines labelled in the column's units.
 * A score's or a result's runs in round steps of about a quarter of the readings' spread, from the step at or below a quarter-step under the lowest, never below zero for results that are not, to the step at or above the highest, every other step dropped while there are too many.
 * An amount's runs on log places from the 1, 2, or 5 times a power of ten below its lowest to the one at or above its highest, labelled at each such value, or at powers of ten alone where those are too many; an amount of zero has no log place and sits at the axis start.
 * A clock's amounts take the clock's round values instead: 10, 20, and 30 seconds, 1, 2, 5, 10, 20, and 30 minutes, then 1, 2, or 5 times a power of ten hours, or 10 seconds, 1 and 10 minutes, and powers of ten hours where those are too many.
 */
function axisScale(places: readonly number[], column: BarColumn, most: number) {
  const finite = places.filter(Number.isFinite);
  const low = Math.min(...finite);
  const high = Math.max(...finite);
  const axis = (floor: number, ceiling: number, ticks: { place: number; value: number }[]) => ({
    lift: (place: number) => Math.max(0, (place - floor) / (ceiling - floor)),
    // A gridline falls on a round value, so zero decimals before its unit, and zero minutes after its hours, say nothing: "40.0%" → "40%", "$1.00" → "$1", "2h 0m" → "2h".
    ticks: ticks.map(({ place, value }) => ({
      place,
      label: column
        .format(value)
        .replace(/\.0+(?=\D*$)/, "")
        .replace(/ 0m$/, ""),
    })),
  });
  if (column.scale !== "linear") {
    // `factors` times each power of ten of `unit`, from a decade below the readings to one above.
    const rounds = (factors: readonly number[], unit = 1) =>
      Array.from(
        { length: Math.ceil(high) - Math.floor(low) + 3 },
        (_, index) => unit * 10 ** (Math.floor(low - Math.log10(unit)) - 1 + index),
      ).flatMap((power) => factors.map((factor) => factor * power));
    const values = (factors: readonly number[], underHour: readonly number[]) =>
      (column.scale === "clock"
        ? [
            ...rounds(factors).filter((value) => value < 10),
            ...underHour,
            ...rounds(factors, 3600).filter((value) => value >= 3600),
          ]
        : rounds(factors)
      ).map((value) => ({ place: Math.log10(value), value }));
    const nice = values([1, 2, 5], [10, 20, 30, 60, 120, 300, 600, 1200, 1800]);
    const floor = Math.max(
      ...nice.filter(({ place }) => place < low - 1e-9).map(({ place }) => place),
    );
    const ceiling = Math.min(
      ...nice.filter(({ place }) => place >= high - 1e-9).map(({ place }) => place),
    );
    const within = (ticks: typeof nice) =>
      ticks.filter(({ place }) => place >= floor - 1e-9 && place <= ceiling + 1e-9);
    const ticks = within(nice).length <= most ? within(nice) : within(values([1], [10, 60, 600]));
    return axis(floor, ceiling, ticks);
  }
  let step = roundStep((high - low || Math.abs(high) || 1) / 4);
  const floor = Math.max(Math.min(low, 0), Math.floor((low - step / 4) / step) * step);
  const ceiling = Math.ceil(high / step) * step;
  while ((ceiling - floor) / step + 1 > most && (ceiling - floor) / step >= 2) step *= 2;
  const ticks = Array.from(
    { length: Math.floor((ceiling - floor) / step + 1e-9) + 1 },
    (_, index) => ({
      place: floor + index * step,
      value: floor + index * step,
    }),
  );
  return axis(floor, ceiling, ticks);
}

/** The smallest of 1, 2, 2.5, and 5 times a power of ten that is at least `least`. */
function roundStep(least: number): number {
  const power = 10 ** Math.floor(Math.log10(least));
  return [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((step) => step >= least)!;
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
            total: read.length,
          },
        ];
  });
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
        return value == null ? null : { text: formatScore(value), amount: value, estimated: false };
      },
      format: formatScore,
      reference: null,
      scale: "linear",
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
      reference: 1,
      scale: "log",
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
      reference: null,
      scale: "log",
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
              amount: result.value,
              estimated: result.estimated,
            };
      },
      format: (value) => formatDashboardMetric(value, column),
      reference: null,
      scale: "linear",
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
    reference: null,
    scale:
      "source" in column && column.metric === "seconds" && column.format === "duration"
        ? "clock"
        : "log",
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
    : { text: format(amount), amount, estimated };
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
