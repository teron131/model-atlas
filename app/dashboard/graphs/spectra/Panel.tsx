"use client";

/** Spectra places every model by its standing in each domain, names each podium, and traces the readout model or the models located together across the sky. */

import { group } from "d3-array";
import { memo, type MouseEvent, type RefObject, useLayoutEffect, useMemo, useState } from "react";

import { domainShares } from "../../../shared/DomainShares";
import { FOLLOW_MS, mix, useGlide } from "../../shared/motion";
import { providerChartColor, providerDisplayName, providerLogo } from "../../shared/provider-theme";
import { hashUnit } from "../../shared/sky-light";
import { ColumnTooltip, useColumnTooltip } from "../../table/ColumnTooltip";
import { formatOrdinal } from "../../table/format";
import { type ColumnWeightGroup, type DashboardColumnTooltip } from "../../table/tooltips";
import {
  type ChartBenchmark,
  type ChartData,
  type ChartDomain,
  type ChartRow,
  findDocuments,
  findId,
  findSuggestion,
  NOTHING_FOUND,
} from "../chart-data";
import { ChartFind, chartFindMatches, lastLocated, useChartFind } from "../ChartFind";
import { InstrumentReadout, type ReadoutFigure } from "../ChartReadout";
import { FigureRegion } from "../FigureRegion";
import { nearestPoint, pointerPosition, usePick } from "../plot/Interaction";
import { CHART_WIDTH } from "../plot/Primitives";
import { balancedNameLines, clippedName, DomainTile, PlotLogo } from "../plot/RowChart";
import { MUTED_STAR_GLOW } from "../plot/sky-renderer";
import { type FigureStar, SkyFigure, StarMarks } from "../plot/SkyFigure";
import { useChartLayout } from "../use-chart-layout";

import graphs from "../graphs.module.css";
import styles from "./spectra.module.css";

type Standing = {
  row: ChartRow;
  score: number;
  /** The share of the domain's benchmark weight the model reports, as Atlas measures evidence support. */
  support: number;
  /** Place among the domain's ranked models, those with at least half its weight reported; null below that. */
  rank: number | null;
};
type Pointed = { row: string; domain: string };
type DomainStandings = ChartDomain & {
  /** The benchmarks that count toward the domain, heaviest first, each with its share of the domain's weight. */
  weights: { benchmark: ChartBenchmark; weight: number }[];
  /** Every model with a result in the domain, best first. */
  standings: Standing[];
  /** The ranked models, best first: the podium and every place come from these. */
  ranked: Standing[];
  byRow: Map<string, Standing>;
};

const CAPTURE = { title: "Benchmark spectra", fileName: "model-atlas-spectra" };
const MIN_SUPPORT = 0.5;
// The pinned strip keeps the place names and scale visible while the domains scroll.
const LEFT = 70;
const MIN_COLUMN = 67;
// Text starts this far into its column.
const INSET = 4;
// A podium name's width per character, a generous mean for its face, so only a name wider than its column is squeezed into it.
const NAME_PER_CHAR = 6.4;
const HEAD = { chip: 14, count: 25, name: 44, height: 56 };
const PLACE_ROW = 48;
const GAP = 14;
const PLOT = { full: 400, compact: 300 };
// A domain's first three places in falling light: each place's label, its star's role and light, and its star's size where the SVG paints it; the models named on the podium all keep full light.
const PODIUM = [
  { label: "1st", role: "leader", glow: 1, radius: 4 },
  { label: "2nd", role: "frontier", glow: 0.9, radius: 3.4 },
  { label: "3rd", role: "frontier", glow: 0.6, radius: 3 },
] as const;
// The podium's three stars take the column's left, middle, and right thirds in an order drawn from the domain, so the best is not always in the middle and tied results never stack.
const PODIUM_THIRDS = [-0.3, 0, 0.3] as const;
const THIRD_ORDERS = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
] as const;
// A star below the podium: its light and its size where the SVG paints it. A column packs dozens of these, so the sky renderer already dims them to its crowding floor; much below this they fade out of the middle of the plot.
const FIELD_GLOW = 0.85;
const FIELD_RADIUS = 2.2;
// The space over the highest score holds its reading clear of the podium.
const SKY_TOP = 26;
// A model reporting under half of a domain's weight still has its star there, at this share of a ranked star's light, since its standing rests on part of the domain.
const UNRANKED_LIGHT = 0.45;
const everyDomainHasCard = () => true;

export const SpectraPanel = memo(function SpectraPanel({ data }: { data: ChartData }) {
  const [hovered, setHovered] = useState<Pointed | null>(null);
  // A clicked star or name holds its model.
  const [picked, setPicked] = usePick<Pointed>();
  const card = useColumnTooltip<string>(everyDomainHasCard);
  const layout = useChartLayout(CHART_WIDTH);
  const domains = useMemo(() => domainStandings(data), [data]);
  const active = hovered ?? picked;
  const pointedDomain = domains.find(
    (domain) => domain.key === active?.domain && domain.byRow.has(active.row),
  );
  const pointed = pointedDomain == null ? null : active;
  const documents = useMemo(
    () =>
      findDocuments(data.rows.filter((row) => domains.some((domain) => domain.byRow.has(row.key)))),
    [data.rows, domains],
  );
  const [find, setFind] = useChartFind("spectra-find", documents, findSuggestion, findId);
  const matches = useMemo(
    () => chartFindMatches(find, documents, findSuggestion, (row) => row.key),
    [find, documents],
  );
  const width = Math.max(layout.width, LEFT + domains.length * MIN_COLUMN);
  const column = (width - LEFT) / domains.length;
  const nameRoom = column - 2 * INSET;
  const plot = layout.compact ? PLOT.compact : PLOT.full;
  const placeTop = (place: number) => HEAD.height + place * PLACE_ROW;
  const plotTop = placeTop(PODIUM.length) + GAP;
  const plotBottom = plotTop + plot;
  // The foot holds the scale's lowest name, on the planet beneath the edge's light.
  const height = plotBottom + 26;
  const bounds = { left: LEFT, right: width, top: plotTop, bottom: plotBottom };
  const marks = useMemo(
    () =>
      domains.flatMap((domain, index) => {
        const order = THIRD_ORDERS[Math.floor(hashUnit(domain.key) * THIRD_ORDERS.length)]!;
        return domain.standings.map((standing, position) => {
          const key = `${domain.key}|${standing.row.key}`;
          const place =
            standing.rank != null && standing.rank <= PODIUM.length ? standing.rank - 1 : null;
          const podium = place == null ? undefined : PODIUM[place];
          const offset =
            place == null
              ? spread(position + 1, key) * 0.42
              : PODIUM_THIRDS[order[place]!]! + (hashUnit(key) * 2 - 1) * 0.08;
          return {
            key,
            domain,
            index,
            standing,
            podium,
            color: providerChartColor(standing.row.provider),
            x: LEFT + (index + 0.5 + offset) * column,
            y: plotTop + SKY_TOP + (1 - standing.score) * (plot - SKY_TOP - 10),
          };
        });
      }),
    [domains, column, plotTop, plot],
  );
  const leader = data.rows.reduce<ChartRow | null>(
    (best, row) => (best == null || row.intelligence > best.intelligence ? row : best),
    null,
  );
  // The resting trace keeps the other models visible at full light. Searching replaces it, even while the query is still being typed.
  const shown = pointed?.row ?? lastLocated(find.located) ?? leader?.key;
  const traced = new Set(pointed == null ? find.located.keys() : [pointed.row]);
  if (pointed == null && matches == null && leader != null) traced.add(leader.key);
  // Two traces can share emphasis because their scores fit above and below the stars.
  const isPrimary = (row: string) => (traced.size <= 2 ? traced.has(row) : row === shown);
  const lit = (row: string) =>
    traced.has(row) || (pointed == null && (matches == null || matches.has(row)));
  const stars: FigureStar[] = marks.map(({ key, standing, x, y, podium, color }) => {
    const { row, rank } = standing;
    const primary = isPrimary(row.key);
    const onTrace = traced.has(row.key);
    const visible = lit(row.key);
    const named = onTrace || (matches != null && visible);
    const glow = podium?.glow ?? FIELD_GLOW * (rank == null ? UNRANKED_LIGHT : 1);
    return {
      key,
      x,
      y,
      color,
      role: primary ? "leader" : (podium?.role ?? "star"),
      glow: onTrace ? 1 : visible ? glow : glow * MUTED_STAR_GLOW,
      scale: primary ? 1.18 : named && !podium ? 1.5 : undefined,
      radius: onTrace ? 4.5 : (podium?.radius ?? FIELD_RADIUS),
    };
  });
  const trace = marks.filter((mark) => traced.has(mark.standing.row.key));
  const lines = group(trace, (mark) => mark.standing.row);
  const tracedRow = data.rows.find((row) => row.key === shown) ?? leader;
  const scores = trace.filter((mark) => isPrimary(mark.standing.row.key));
  const atPointer = (event: MouseEvent<SVGRectElement>) => {
    const mark = nearestPoint(pointerPosition(event), bounds, marks);
    return mark == null ? null : { row: mark.standing.row.key, domain: mark.domain.key };
  };

  const carded = domains.find((domain) => domain.key === card.tooltip?.key);

  if (data.rows.length === 0)
    return (
      <FigureRegion id="leaderboard" capture={CAPTURE}>
        <p className={graphs.emptyChart} role="status">
          {NOTHING_FOUND}
        </p>
      </FigureRegion>
    );
  return (
    <>
      <FigureRegion
        id="leaderboard"
        capture={CAPTURE}
        top={
          <>
            {tracedRow != null && (
              <InstrumentReadout
                className={graphs.findReadout}
                label="Model details"
                {...modelReadout(domains, tracedRow, pointedDomain ?? null)}
              />
            )}
            <ChartFind
              label="Locate models on Spectra"
              find={find}
              documents={documents}
              describe={findSuggestion}
              onChange={setFind}
              nothingFound={() => NOTHING_FOUND}
            />
          </>
        }
      >
        <SkyFigure
          layout={layout}
          width={width}
          overview={(scroller) => (
            <DomainOverview
              scroller={scroller}
              domains={domains}
              model={tracedRow}
              width={layout.width - LEFT}
              column={column}
            />
          )}
          pinned={{
            width: LEFT,
            marks: (
              <>
                <text className={styles.domainCount} x={0} y={HEAD.count}>
                  Benchmarks
                </text>
                {PODIUM.map(({ label }, index) => (
                  <text key={label} className={graphs.plotNote} x={0} y={placeTop(index) + 12}>
                    {label}
                  </text>
                ))}
                <text className={graphs.plotNote} x={0} y={plotTop + SKY_TOP + 3}>
                  Best
                </text>
                <text className={graphs.plotNote} x={0} y={plotBottom + 18}>
                  Lowest
                </text>
              </>
            ),
          }}
          height={height}
          bounds={bounds}
          stars={stars}
          flare={pointed == null ? null : `${pointed.domain}|${pointed.row}`}
          found={[...find.located].flatMap(([row, at]) =>
            marks.flatMap((mark) => (mark.standing.row.key === row ? [{ key: mark.key, at }] : [])),
          )}
          altitude
          horizon="foot"
          clearing={bounds}
          label={`Every model's standing in each of ${domains.length} domains, with each domain's three best named`}
          onLeave={() => setHovered(null)}
        >
          <line className={graphs.rowRule} x1={LEFT} x2={width} y1={plotBottom} y2={plotBottom} />
          {domains.map((domain, index) => {
            const left = LEFT + index * column;
            return (
              <g key={domain.key}>
                <DomainTile domain={domain.key} x={left + INSET} y={HEAD.chip} />
                <text className={styles.domainName} x={left + INSET} y={HEAD.name}>
                  {domain.name}
                </text>
                <text className={styles.domainCount} x={left + INSET + 20} y={HEAD.count}>
                  {domain.weights.length}
                </text>
                <rect
                  className={styles.headerHit}
                  data-pans
                  x={left}
                  y={0}
                  width={column}
                  height={HEAD.height}
                  tabIndex={0}
                  aria-label={`${domain.name} benchmarks`}
                  onMouseEnter={(event) => card.show(event, domain.key)}
                  onFocus={(event) => card.show(event, domain.key)}
                  onMouseLeave={card.end}
                  onBlur={card.end}
                />
                {domain.ranked.slice(0, PODIUM.length).map((standing, place) => {
                  const [first, second] = balancedNameLines(standing.row.name, 9);
                  const top = placeTop(place);
                  const scoreLine = top + 38;
                  const dimmed = !lit(standing.row.key);
                  const logo = providerLogo(standing.row.provider);
                  return (
                    <g
                      key={standing.row.key}
                      opacity={dimmed ? 0.4 : 1}
                      className={`${styles.place} ${graphs.dims}`}
                      data-traced={traced.has(standing.row.key) || undefined}
                      data-keeps-pick
                      data-pans
                      onPointerEnter={(event) => {
                        if (event.pointerType !== "touch")
                          setHovered({ row: standing.row.key, domain: domain.key });
                      }}
                      onPointerLeave={() => setHovered(null)}
                      onClick={() => setPicked({ row: standing.row.key, domain: domain.key })}
                    >
                      {[first, second].map((part, line) =>
                        part == null ? null : (
                          <text
                            key={line}
                            className={styles.podiumName}
                            x={left + INSET}
                            y={top + 12 + line * 13}
                            textLength={
                              part.length * NAME_PER_CHAR > nameRoom ? nameRoom : undefined
                            }
                            lengthAdjust="spacingAndGlyphs"
                          >
                            {clippedName(part, 14)}
                          </text>
                        ),
                      )}
                      {/* The logo heads the score's line, so both of the name's lines get the column's whole width. */}
                      <PlotLogo href={logo} x={left + INSET} y={scoreLine - 10} size={12} />
                      <text
                        className={styles.podiumScore}
                        x={left + INSET + (logo ? 16 : 0)}
                        y={scoreLine}
                      >
                        {Math.round(standing.score * 100)}
                      </text>
                      <rect
                        className={graphs.hit}
                        x={left + 2}
                        y={top}
                        width={column - 4}
                        height={PLACE_ROW}
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}
          {/* Keyed by position, so pointing at another model bends the line on show into that model's. */}
          {Array.from(lines, ([row, line], position) => (
            <Trace
              key={position}
              model={row.key}
              marks={line}
              provider={row.provider}
              primary={isPrimary(row.key)}
            />
          ))}
          <StarMarks stars={stars} />
          {scores.map(({ key, index, standing, x, y }, position) => {
            const left = LEFT + index * column;
            const previous = scores[position - 1];
            const below = previous?.index === index && y - previous.y < 23;
            return (
              <text
                key={key}
                className={styles.score}
                x={Math.max(left + 15, Math.min(left + column - 15, x))}
                y={below ? Math.min(y + 20, plotBottom - 3) : y - 13}
                textAnchor="middle"
              >
                {Math.round(standing.score * 100)}
                {standing.rank == null ? "*" : null}
              </text>
            );
          })}
          <rect
            className={graphs.hit}
            data-pans
            data-keeps-pick
            x={LEFT}
            y={plotTop}
            width={width - LEFT}
            height={plot}
            onPointerMove={(event) => {
              if (event.pointerType === "touch" || event.buttons) return;
              const next = atPointer(event);
              setHovered((held) =>
                held?.row === next?.row && held?.domain === next?.domain ? held : next,
              );
            }}
            onPointerLeave={() => setHovered(null)}
            onClick={(event) => setPicked(atPointer(event))}
          />
        </SkyFigure>
        {domains.some((domain) => domain.ranked.length < domain.standings.length) ? (
          <p className={`${graphs.captionNote} ${styles.support}`}>
            * Unranked. The model reports less than {MIN_SUPPORT * 100}% of the domain’s benchmark
            weight.
          </p>
        ) : null}
      </FigureRegion>
      {card.tooltip == null || carded == null ? null : (
        <ColumnTooltip
          content={domainCard(carded)}
          anchor={card.tooltip.anchor}
          phase={card.tooltip.phase}
          onMouseEnter={card.hold}
          onMouseLeave={card.release}
        />
      )}
    </>
  );
});

/** The window rides the native scroll position so swiping the sky and dragging the overview stay in step without redrawing the main plot. */
function DomainOverview({
  scroller,
  domains,
  model,
  width,
  column,
}: {
  scroller: RefObject<HTMLDivElement | null>;
  domains: readonly DomainStandings[];
  model: ChartRow | null;
  width: number;
  column: number;
}) {
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    const node = scroller.current!;
    const sync = () => setOffset(node.scrollLeft);
    sync();
    node.addEventListener("scroll", sync);
    return () => node.removeEventListener("scroll", sync);
  }, [scroller]);
  const full = column * domains.length;
  const left = Math.max(0, Math.min(full - width, offset));
  const scale = width / full;
  const windowStyle = {
    width,
    "--start": `${left * scale}px`,
    "--window": `${width * scale}px`,
  };
  const first = Math.round(left / column);
  const last = Math.round((left + width) / column) - 1;
  const scores = domains.flatMap((domain, index) => {
    const entry = model == null ? null : domain.byRow.get(model.key);
    return entry == null ? [] : [{ index, score: entry.score }];
  });
  // Like the Timeline overview, fit this model's range into the strip. The main plot keeps the full score scale.
  const low = Math.min(...scores.map((point) => point.score));
  const high = Math.max(...scores.map((point) => point.score));
  const points = scores.map(({ index, score }) => ({
    index,
    x: ((index + 0.5) * width) / domains.length,
    y: high === low ? 18 : 7 + (22 * (high - score)) / (high - low),
  }));
  return (
    <div className={styles.overview} data-capture-exclude data-keeps-pick>
      <div className={styles.domainRange} style={{ width: LEFT }}>
        Domains
        <br />
        <strong>
          {first + 1}–{last + 1}
        </strong>{" "}
        / {domains.length}
      </div>
      <label style={windowStyle}>
        <svg viewBox={`0 0 ${width} 36`} aria-hidden="true" fill="currentColor">
          <Trace model={model?.key ?? ""} marks={points} provider={model?.provider} primary />
          {points.map(({ index, x, y }) =>
            index >= first && index <= last ? (
              <path
                key={index}
                transform={`translate(${x} ${y})`}
                d="M0 -4.5Q.5 -.5 4.5 0Q.5 .5 0 4.5Q-.5 .5 -4.5 0Q-.5 -.5 0 -4.5Z"
              />
            ) : (
              <circle key={index} cx={x} cy={y} r={1.75} />
            ),
          )}
        </svg>
        <input
          type="range"
          aria-label="Visible domains"
          aria-valuetext={`${domains[first]!.name} to ${domains[last]!.name}`}
          min={0}
          max={full - width}
          value={left}
          onChange={(event) => {
            scroller.current!.scrollLeft = event.target.valueAsNumber;
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            scroller.current!.scrollLeft += event.key === "ArrowRight" ? column : -column;
          }}
        />
      </label>
    </div>
  );
}

/** A model's mark in one domain, by the domain's place on the plot. */
type TraceMark = { index: number; x: number; y: number };

/** A model's line through its stars, which opens level and bends into its shape, then from one model's shape into the next's. */
function Trace({
  model,
  marks,
  provider,
  primary,
}: {
  model: string;
  marks: readonly TraceMark[];
  provider: ChartRow["provider"] | undefined;
  primary: boolean;
}) {
  // Each curve meets the measured stars horizontally. Only a dashed chord crosses a missing domain.
  const line = useGlide({
    target: marks,
    change: model,
    ms: FOLLOW_MS,
    opens: true,
    between: bend,
  });
  let path = "";
  let gaps = "";
  line.forEach(({ index, x, y }, i) => {
    const before = line[i - 1];
    if (before == null || index !== before.index + 1) {
      if (before != null) gaps += `M ${before.x} ${before.y} L ${x} ${y}`;
      path += `M ${x} ${y}`;
      return;
    }
    const middle = (before.x + x) / 2;
    path += `C ${middle} ${before.y} ${middle} ${y} ${x} ${y}`;
  });
  return (
    <g
      className={styles.trace}
      opacity={primary ? 1 : 0.36}
      style={{ color: providerChartColor(provider) }}
    >
      {primary && <path className={styles.traceLight} d={path} />}
      <path d={path} />
      {gaps && <path className={styles.traceGap} d={gaps} />}
    </g>
  );
}

/** `to`'s marks on their way from the line through `from`, met on its chord where that line has no mark of its own, or from a level line where there was none. */
function bend(
  from: readonly TraceMark[] | null,
  to: readonly TraceMark[],
  share: number,
): readonly TraceMark[] {
  return to.map((mark) => {
    const after = from?.find(({ index }) => index >= mark.index) ?? from?.at(-1);
    const before = from?.filter(({ index }) => index <= mark.index).at(-1) ?? after;
    if (before == null || after == null) return { ...mark, y: mix(to[0]!.y, mark.y, share) };
    const along =
      after.index === before.index ? 0 : (mark.index - before.index) / (after.index - before.index);
    return {
      ...mark,
      x: mix(before.index === mark.index ? before.x : mark.x, mark.x, share),
      y: mix(mix(before.y, after.y, along), mark.y, share),
    };
  });
}

/** Each domain's models, best first: a benchmark counts toward every domain it is labelled with, weighted by its share there, and a model's score is the weighted mean of its places in the observed range of the domain's benchmarks it reports, across every leaderboard row; only models reporting at least half the domain's weight are ranked. */
function domainStandings(data: ChartData): DomainStandings[] {
  return data.domains.map((domain) => {
    const benchmarks = data.benchmarks.filter((benchmark) => domain.key in benchmark.shares);
    const ranges = benchmarks.flatMap((benchmark) =>
      benchmark.range == null
        ? []
        : [{ benchmark, ...benchmark.range, weight: benchmark.shares[domain.key]! }],
    );
    const total = ranges.reduce((sum, range) => sum + range.weight, 0);
    const weights = ranges
      .map(({ benchmark, weight }) => ({ benchmark, weight: weight / total }))
      .sort((a, b) => b.weight - a.weight);
    const scored = data.rows
      .flatMap((row) => {
        const places = ranges.flatMap(({ benchmark, min, max, weight }) => {
          const value = row.benchmarks[benchmark.key];
          return value == null ? [] : [{ place: (value - min) / (max - min), weight }];
        });
        const reported = places.reduce((sum, { weight }) => sum + weight, 0);
        return places.length === 0
          ? []
          : [
              {
                row,
                score:
                  places.reduce((sum, { place, weight }) => sum + place * weight, 0) / reported,
                support: reported / total,
              },
            ];
      })
      .sort((a, b) => b.score - a.score);
    let ranks = 0;
    const standings = scored.map((standing) => ({
      ...standing,
      rank: standing.support >= MIN_SUPPORT ? ++ranks : null,
    }));
    return {
      ...domain,
      weights,
      standings,
      ranked: standings.filter((standing) => standing.rank != null),
      byRow: new Map(standings.map((standing) => [standing.row.key, standing])),
    };
  });
}

// A domain's header card: its benchmarks as a weights map in the domain's colour, frontier benchmarks on the left and baseline ones on the right, every tile's area its share of the domain's weight.
function domainCard(domain: DomainStandings): DashboardColumnTooltip {
  const blocks = (["frontier", "baseline"] as const).flatMap((group): ColumnWeightGroup[] => {
    const items = domain.weights
      .filter(({ benchmark }) => benchmark.group === group)
      .map(({ benchmark, weight }) => ({
        name: benchmark.label,
        label: benchmark.columnLabel,
        share: weight * 100,
        domains: domainShares(benchmark.key),
      }));
    return items.length === 0
      ? []
      : [
          {
            title: group === "frontier" ? "Frontier" : "Baseline",
            domain: domain.key,
            items,
          },
        ];
  });
  return {
    title: domain.name,
    body: domain.definition,
    domain: domain.key,
    weights: {
      unit: "percent",
      arrangement: "columns",
      caption: "Benchmarks",
      groups: blocks,
      unweighted: [],
    },
  };
}

function modelReadout(
  domains: readonly DomainStandings[],
  row: ChartRow,
  domain: DomainStandings | null,
) {
  const ranked = domains
    .flatMap((each) => {
      const own = each.byRow.get(row.key);
      return own?.rank == null ? [] : [{ domain: each, score: own.score }];
    })
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  const worst = ranked.at(-1);
  const led = domains.filter((each) => each.byRow.get(row.key)?.rank === 1).length;
  return {
    name: row.name,
    logo: providerLogo(row.provider),
    detail: [providerDisplayName(row.provider)],
    figures: [
      domain == null
        ? { value: `${led}/${domains.length}`, label: { full: "domains led", short: "led" } }
        : domainFigure(domain, domain.byRow.get(row.key)!),
      ...(best == null || worst == null
        ? []
        : [
            {
              value: String(Math.round(best.score * 100)),
              label: { full: `strongest, ${best.domain.name}`, short: best.domain.name },
            },
            {
              value: String(Math.round(worst.score * 100)),
              label: { full: `weakest, ${worst.domain.name}`, short: worst.domain.name },
            },
          ]),
    ],
  };
}

function domainFigure(domain: DomainStandings, standing: Standing): ReadoutFigure {
  const value = String(Math.round(standing.score * 100));
  return standing.rank == null
    ? {
        value,
        label: {
          full: `${domain.name}, unranked at ${Math.round(standing.support * 100)}% support`,
          short: `${domain.name}, unranked`,
        },
      }
    : {
        value,
        label: {
          full: `${domain.name}, ${formatOrdinal(standing.rank)} of ${domain.ranked.length}`,
          short: `${domain.name}, ${formatOrdinal(standing.rank)}`,
        },
      };
}

// A place in -1…1 across a column for the star at `position` in its domain's order: successive positions, which sit close in height, step by the golden ratio so they land far apart sideways, and a steady jitter from `key` breaks the steps' pattern so the field looks scattered.
function spread(position: number, key: string): number {
  const step = position * 0.618034 + (hashUnit(key) * 2 - 1) * 0.3;
  return (((step % 1) + 1) % 1) * 2 - 1;
}
