"use client";

/** Duels ranks models on shared Intelligence benchmarks and shows one comparison beside the standings or beneath the selected row. */

import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { BenchmarkDomain } from "../../../../src/model-atlas/benchmarks/catalog";
import { clamp, medianOfFinite } from "../../../../src/model-atlas/math-utils";
import { FOLLOW_MS, mix, useGlide } from "../../shared/motion";
import { providerChartColor, providerLogo } from "../../shared/provider-theme";
import {
  type HeaderTooltipEnd,
  type HeaderTooltipHandler,
  useRowCards,
} from "../../table/ColumnTooltip";
import {
  type ChartBenchmark,
  type ChartData,
  type ChartRow,
  findDocuments,
  findId,
  findSuggestion,
  NOTHING_FOUND,
  TOP_MODELS,
  topAndFound,
} from "../chart-data";
import {
  ChartFind,
  chartFindMatches,
  foundModelsPhrase,
  lastLocated,
  useChartFind,
} from "../ChartFind";
import { InstrumentReadout } from "../ChartReadout";
import { FigureRegion } from "../FigureRegion";
import { usePick } from "../plot/Interaction";
import { CHART_WIDTH, StarMark } from "../plot/Primitives";
import {
  BAR_STAR_SCALE,
  clippedName,
  DOMAIN_TILE,
  DomainTile,
  PlotLogo,
  QUIET,
  RowLabel,
  ROWS_ABOVE_HORIZON,
  Trail,
} from "../plot/RowChart";
import { MUTED_STAR_GLOW, type SkyPlotStar } from "../plot/sky-renderer";
import { SkyFigure } from "../plot/SkyFigure";
import { useChartLayout } from "../use-chart-layout";
import {
  type Duel,
  duelKey,
  duelStandings,
  firstDuel,
  type Lead,
  margin,
  MIN_SHARED,
  outcome,
  type Standing,
} from "./standings";

import graphs from "../graphs.module.css";
import styles from "./duels.module.css";

const CAPTURE = { title: "Head to head", fileName: "model-atlas-duels" };
const RECORD_HEAD = 24;
const BOUT_HEAD = 54;
// Each opponent's lab logo stands over its dot column with its name read upward above it, and the move column's heading beside them starts level with the names: a generous mean width of the names' characters, the gap under the logos, the logo's size at most, as a row's, and the gap between logo and name.
const COLUMN = { perChar: 6.2, gap: 8, logo: 14, logoGap: 4 };
const MOVE_HEADING = "vs Intelligence rank";
// A standings row's height side by side with the bout, and stacked above it.
const ROW = { full: 44, stacked: 40, twoLine: 54 };
// Where the dots beside a name would be narrower than side by side, as on a phone, a row takes two lines: its name, record, and move, then its dots across the full width. These are the two lines' centres and where the dots' taps begin.
const TWO_LINE = { text: 16, dots: 38, hitTop: 26 };
// The column at a standings row's end that holds its model's move.
const SHIFT = 26;
// A row's name column is its logo's room plus this much per character of the longest name, a generous mean for the names' face, so the record after it clears every name.
const NAME = { logo: 22, perChar: 7 };
// Keep the outcome key clear of the opponent headers even when filtering leaves only short names.
const RECORD = { width: 48, gap: 14, legend: 190 };
// Each opponent's dot holds a slot in the standings' order, so a slot is the same opponent in every row and the model's own, left empty, falls on the diagonal. Side by side the slots take what the bout leaves them, from the least up to full, and below the least the bout stacks under the standings; stacked, they share the row's width up to the widest.
const SLOT = { least: 24, full: 30, widest: 64 };
// Side by side, every bout spans the standings' full height, so the plot holds still from one duel to the next and ends level with the standings, or below them where the longest duel needs more; stacked, a bout opened under its row takes only its rows' height, up to this. A row of the bout takes up to its `BOUT_ROW`, which side by side is a standings row's height, and a long duel's rows sit closer, down to the least that keeps a name clear of the result above it.
const BOUT_BOX = TOP_MODELS * ROW.full;
const BOUT_ROW = { full: ROW.full, stacked: 38, narrow: 32, least: 26 };
// A bout's benchmark names sit against its centre, each over its own result and line: the gaps from the centre to the chip and the chip to the name, a generous mean width of the names' monospaced characters, and how far the name and the line under it stand from their row's middle at most.
const LABEL = { axisGap: 6, chipGap: 5, perChar: 7.1, rise: 7 };
// A line's own model's result reads before it, in the caption's mono about this wide per character, this far from the line.
const RESULT = { perChar: 6.6, gap: 6 };
// Room past a line's end for its star and its lead, which reads `gap` past the end so it clears the star's body, up to "+99.9".
const LEAD = { room: 44, gap: 10 };
const GUTTER = 32;
// The least width the bout keeps beside the standings, and how far a stacked duel opened under its row sits from the rows around it.
const LEAST_BOUT = 360;
const INLINE_GAP = 8;
// Wins grow brighter with the share of decided benchmarks separating the models. From `rays` up they carry the frontier star's rays, while the selected win always flares.
const MARGIN = {
  rays: 0.7,
  glow: 0.65,
  scale: { least: 0.83, most: 1.12 },
  core: { least: 2.5, most: 4 },
};

type Pointed = { row: string; opponent: string };
/** Where the stacked rows sit at a render, which the next compares to hold the rows in view still. */
type Placement = { open: string | null; order: string; rowHeight: number; tops: number[] };

export const DuelsPanel = memo(function DuelsPanel({ data }: { data: ChartData }) {
  const [hovered, setHovered] = useState<Pointed | null>(null);
  const cards = useRowCards(data.benchmarkCard);
  const documents = useMemo(() => findDocuments(data.rows), [data.rows]);
  const [find, setFind] = useChartFind("duels-find", documents, findSuggestion, findId);
  const layout = useChartLayout(CHART_WIDTH);
  const { width, compact } = layout;
  const ranked = useMemo(
    () => [...data.rows].sort((a, b) => b.intelligence - a.intelligence),
    [data.rows],
  );
  const { top: strongest, found } = useMemo(
    () => topAndFound(ranked, (row) => find.located.has(row.key)),
    [ranked, find.located],
  );
  const standings = useMemo(
    () => duelStandings([...strongest, ...found], data.benchmarks),
    [strongest, found, data.benchmarks],
  );
  const count = standings.length;
  const foundPhrase = foundModelsPhrase(found.length);
  const matches = useMemo(
    () => chartFindMatches(find, documents, findSuggestion, (row) => row.key),
    [find, documents],
  );

  const nameEnd =
    NAME.logo + Math.max(0, ...standings.map(({ row }) => row.name.length)) * NAME.perChar;
  const recordRight = nameEnd + RECORD.width;
  const dotsLeft = Math.max(recordRight + RECORD.gap, RECORD.legend);
  const sideSlot = Math.min(
    SLOT.full,
    (width - GUTTER - LEAST_BOUT - dotsLeft - SHIFT) / Math.max(1, count),
  );
  const stacked = compact || sideSlot < SLOT.least;
  // A clicked duel holds until a click lands elsewhere, which brings back the resting duel: side by side in the bout, stacked open beneath its row.
  const [picked, setPicked] = usePick<Pointed>();
  const duelOf = (pointed: Pointed | null) =>
    pointed == null
      ? undefined
      : standings.find((standing) => standing.row.key === pointed.row)?.duels.get(pointed.opponent);
  // At rest the bout shows the model found last, or else the top model, against its strongest opponent by Intelligence.
  const foundLast = lastLocated(find.located);
  const shown = standings.find((standing) => standing.row.key === foundLast) ?? standings[0];
  const rest = shown == null ? undefined : firstDuel(shown, standings);
  // A hover previews the readout but must not move the stacked rows beneath the pointer.
  const preview = duelOf(hovered);
  const selectedDuel = duelOf(picked) ?? rest;
  const pointed = preview ?? selectedDuel;
  const bout = stacked ? selectedDuel : pointed;
  const litDuel = stacked ? preview : pointed;
  const slots = (start: number) =>
    Math.min(SLOT.widest, (width - SHIFT - start) / Math.max(1, count));
  const twoLine = stacked && slots(dotsLeft) < SLOT.least;
  const dotsStart = twoLine ? 0 : dotsLeft;
  const slot = stacked ? slots(dotsStart) : sideSlot;
  const shiftRight = dotsStart + count * slot + SHIFT;
  const slotX = (column: number) => dotsStart + (column + 0.5) * slot;
  const columns = new Map(standings.map((standing, column) => [standing.row, column]));
  const columnX = (row: ChartRow) => slotX(columns.get(row)!);
  // On two lines the record ends where the dots under it end, beside the move.
  const recordX = twoLine ? shiftRight - SHIFT : recordRight;
  const side = stacked ? width : shiftRight;
  const rowHeight = twoLine ? ROW.twoLine : stacked ? ROW.stacked : ROW.full;
  const heads = [
    ...standings.map((standing, column) => ({
      key: standing.row.key,
      x: slotX(column),
      text: standing.row.name,
      logo: providerLogo(standing.row.provider),
      lit: litDuel?.opponent === standing.row,
    })),
    // The moves are right-aligned, so their heading stands over their middle.
    { key: "move", x: shiftRight - 7, text: MOVE_HEADING, logo: null, lit: false },
  ];
  // A narrow phone's slots shrink the logos to keep a gap between them.
  const logo = Math.min(COLUMN.logo, slot - 2);
  const nameBase = COLUMN.gap + logo + COLUMN.logoGap;
  // On two lines the dot columns start at the left edge, so the record's heading takes its own line over their names.
  const top =
    Math.max(
      RECORD_HEAD,
      nameBase + COLUMN.gap + Math.max(...heads.map(({ text }) => text.length)) * COLUMN.perChar,
    ) + (twoLine ? RECORD_HEAD : 0);
  const openIndex = stacked ? standings.findIndex(({ row }) => row === bout?.row) : -1;
  const split = top + (openIndex + 1) * rowHeight;
  const resting =
    bout &&
    boutShape({
      duel: bout,
      left: stacked ? 0 : side + GUTTER,
      top: stacked ? split + INLINE_GAP : 0,
      width: stacked ? width : width - side - GUTTER,
      box: stacked ? BOUT_BOX : top + count * rowHeight - BOUT_HEAD,
      row: !stacked ? BOUT_ROW.full : width < LEAST_BOUT ? BOUT_ROW.narrow : BOUT_ROW.stacked,
    });
  const shape = useGlide({
    target: resting,
    change: bout ? duelKey(bout) : "",
    ms: FOLLOW_MS,
    opens: true,
    between: stretch,
  });
  const opening = stacked && shape ? shape.height + 2 * INLINE_GAP : 0;
  const rowY = (index: number) => top + index * rowHeight + (index > openIndex ? opening : 0);
  const bottom = rowY(count);
  // Side by side with few models standing, the plot makes room for their longest duel, whichever is pointed.
  const longest = Math.max(
    0,
    ...standings.flatMap(({ duels }) =>
      Array.from(duels.values(), ({ ahead, behind }) => Math.max(ahead.length, behind.length)),
    ),
  );
  const boutBottom = stacked ? 0 : BOUT_HEAD + longest * BOUT_ROW.least;
  const height = Math.max(bottom, boutBottom) + ROWS_ABOVE_HORIZON;
  const held = useHeldRows({
    open: stacked && bout ? duelKey(bout) : null,
    order: standings.map((standing) => standing.row.key).join(),
    rowHeight,
    tops: standings.map((_, index) => rowY(index)),
  });

  const textY = (index: number) => rowY(index) + (twoLine ? TWO_LINE.text : rowHeight / 2);
  const dotY = (index: number) => rowY(index) + (twoLine ? TWO_LINE.dots : rowHeight / 2);
  // The opponent's highlight skips the open bout.
  const columnRuns = [{ top, bottom: opening ? split : bottom }];
  if (opening && openIndex + 1 < count) columnRuns.push({ top: split + opening, bottom });

  // While the find field holds a query, the rows it does not name dim.
  const dimmed = (standing: Standing) => matches != null && !matches.has(standing.row.key);

  const stars: SkyPlotStar[] = standings.flatMap((standing, index) =>
    [...standing.duels.values()].flatMap((duel): SkyPlotStar[] => {
      if (outcome(duel) !== "won") return [];
      const decisive = margin(duel);
      const selected = duel === pointed;
      // How far a plain star has grown toward a rout's.
      const growth = Math.min(1, decisive / MARGIN.rays);
      const glow = selected ? 1 : MARGIN.glow + (1 - MARGIN.glow) * growth;
      return [
        {
          key: duelKey(duel),
          x: columnX(duel.opponent),
          y: dotY(index),
          color: providerChartColor(standing.row.provider),
          role: selected ? "leader" : growth === 1 ? "frontier" : "star",
          glow: dimmed(standing) ? glow * MUTED_STAR_GLOW : glow,
          scale: selected
            ? 1.22
            : MARGIN.scale.least + (MARGIN.scale.most - MARGIN.scale.least) * growth,
        },
      ];
    }),
  );
  // Each lead's star sits at its line's outer end, in its side's lab colour.
  const leadStars: SkyPlotStar[] =
    shape == null
      ? []
      : shape.sides.flatMap(({ color, leads }, side) =>
          leads.map(({ y, end }, index) => ({
            // Each place on a side keeps its star from duel to duel, as it keeps its line.
            key: `lead|${side}|${index}`,
            x: end,
            y,
            color,
            role: index === 0 ? "frontier" : "star",
            glow: 1,
            scale: BAR_STAR_SCALE,
          })),
        );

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
            {pointed != null && (
              <InstrumentReadout
                className={graphs.findReadout}
                label="Duel details"
                {...duelReadout(pointed)}
              />
            )}
            <ChartFind
              label="Bring models into the duels"
              find={find}
              documents={documents}
              describe={findSuggestion}
              onChange={setFind}
              nothingFound={() => NOTHING_FOUND}
            />
          </>
        }
        caption={
          <p>
            {`Compare the top ${strongest.length} models by Intelligence${foundPhrase == null ? "" : `, ${foundPhrase},`} head to head: a duel goes to the model that leads on more of the Intelligence benchmarks both report; pairs sharing fewer than ${MIN_SHARED} have none.`}
          </p>
        }
      >
        <SkyFigure
          layout={layout}
          height={height}
          bounds={{ left: 0, right: width, top: 0, bottom: height }}
          horizon="foot"
          clearing={{ left: dotsStart, right: dotsStart + count * slot, top, bottom }}
          textEdges="both"
          stars={[...stars, ...leadStars]}
          flare={pointed == null || outcome(pointed) !== "won" ? null : duelKey(pointed)}
          found={standings.flatMap((standing) => {
            const at = find.located.get(standing.row.key);
            return at == null
              ? []
              : [...standing.duels.values()].flatMap((duel) =>
                  outcome(duel) === "won" ? [{ key: duelKey(duel), at }] : [],
                );
          })}
          label={`Duel records of ${count} models, and one duel's lead on each benchmark`}
          onLeave={() => setHovered(null)}
          underlay={shape && <BoutLines key={duelKey(shape.duel)} shape={shape} />}
        >
          {/* The lit duel's opponent column lights as well as its row, so the dot reads where the two cross. */}
          {litDuel == null
            ? null
            : columnRuns.map((run) => (
                <rect
                  key={run.top}
                  className={styles.opponent}
                  x={dotsStart + columns.get(litDuel.opponent)! * slot}
                  y={run.top}
                  width={slot}
                  height={run.bottom - run.top}
                />
              ))}
          <g transform={`translate(0 ${twoLine ? RECORD_HEAD / 2 : top - COLUMN.gap})`}>
            <text className={graphs.plotNote}>Record</text>
            <circle className={styles.win} cx={55} cy={-3} r={2.6} />
            <text className={graphs.plotNote} x={64}>
              Win
            </text>
            <circle className={styles.loss} cx={98} cy={-3} r={3} />
            <text className={graphs.plotNote} x={107}>
              Loss
            </text>
            <circle className={styles.draw} cx={147} cy={-3} r={1.5} />
            <text className={graphs.plotNote} x={156}>
              Draw
            </text>
          </g>
          {heads.map(({ key, x, text, logo: href, lit }) => (
            <g key={key}>
              <PlotLogo href={href} x={x - logo / 2} y={top - COLUMN.gap - logo} size={logo} />
              <text
                className={`${graphs.plotNote} ${styles.column}`}
                data-pointed={lit || undefined}
                x={x}
                y={top - nameBase}
                dy="0.34em"
                transform={`rotate(-90 ${x} ${top - nameBase})`}
              >
                {text}
              </text>
            </g>
          ))}
          {standings.map((standing, index) => {
            const y = textY(index);
            const dots = dotY(index);
            const shift = standing.place - index;
            return (
              <g key={standing.row.key}>
                {/* A rule closes each row, under its duel when that is open. */}
                <line
                  className={styles.rule}
                  x1={0}
                  x2={side}
                  y1={rowY(index + 1) - 0.5}
                  y2={rowY(index + 1) - 0.5}
                />
                <RowLabel
                  y={y}
                  name={standing.row.name}
                  provider={standing.row.provider}
                  dimmed={dimmed(standing)}
                />
                <text
                  className={graphs.plotValue}
                  x={recordX}
                  y={y}
                  dy="0.34em"
                  textAnchor="end"
                  opacity={dimmed(standing) ? QUIET.text : 1}
                >
                  {standing.draws > 0
                    ? `${standing.wins} – ${standing.losses} – ${standing.draws}`
                    : `${standing.wins} – ${standing.losses}`}
                </text>
                {shift === 0 ? null : (
                  <text
                    className={styles.shift}
                    data-direction={shift > 0 ? "up" : "down"}
                    x={shiftRight}
                    y={y}
                    dy="0.34em"
                    textAnchor="end"
                  >
                    {`${shift > 0 ? "↑" : "↓"}${Math.abs(shift)}`}
                  </text>
                )}
                <g opacity={dimmed(standing) ? QUIET.mark : 1}>
                  {[...standing.duels.values()].map((duel) => {
                    const x = columnX(duel.opponent);
                    switch (outcome(duel)) {
                      case "won":
                        return (
                          <StarMark
                            key={duelKey(duel)}
                            cx={x}
                            cy={dots}
                            color={providerChartColor(standing.row.provider)}
                            radius={
                              MARGIN.core.least +
                              (MARGIN.core.most - MARGIN.core.least) * margin(duel)
                            }
                          />
                        );
                      case "drawn":
                        return (
                          <circle
                            key={duelKey(duel)}
                            className={styles.draw}
                            cx={x}
                            cy={dots}
                            r={1.5}
                          />
                        );
                      case "lost":
                        return (
                          <circle
                            key={duelKey(duel)}
                            className={styles.loss}
                            cx={x}
                            cy={dots}
                            r={3}
                          />
                        );
                    }
                  })}
                </g>
                {pointed?.row === standing.row ? (
                  <g
                    transform={`translate(${columnX(pointed.opponent)} ${dots}) scale(${Math.min(1, slot / 28)} 1)`}
                  >
                    <path className={styles.focus} d="M-21 0 L-5 -1 V1 Z M21 0 L5 -1 V1 Z" />
                  </g>
                ) : null}
              </g>
            );
          })}
          {/* Every slot holds a hit, its own and unplayed ones inert, so the pointer crosses the dots without a gap and leaving them returns the bout to the held or resting duel. */}
          <g ref={held.hits} onPointerLeave={() => setHovered(null)}>
            {standings.map((standing, index) =>
              standings.map((opponent, column) => {
                const duel = standing.duels.get(opponent.row.key);
                const area = {
                  x: dotsStart + column * slot,
                  y: rowY(index) + (twoLine ? TWO_LINE.hitTop : 0),
                  width: slot,
                  height: rowHeight - (twoLine ? TWO_LINE.hitTop : 0),
                };
                if (duel == null)
                  return (
                    <rect
                      key={`${standing.row.key}|${opponent.row.key}`}
                      {...area}
                      fill="transparent"
                    />
                  );
                const point = { row: standing.row.key, opponent: opponent.row.key };
                return (
                  <rect
                    key={duelKey(duel)}
                    className={graphs.hit}
                    {...area}
                    data-keeps-pick
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "touch") setHovered(point);
                    }}
                    onClick={() => {
                      if (stacked) held.tap(index);
                      setPicked(point);
                    }}
                  />
                );
              }),
            )}
          </g>
          {shape && (
            <g key={duelKey(shape.duel)} data-keeps-pick>
              <Bout shape={shape} openLead={cards.open} onLead={cards.show} onLeadEnd={cards.end} />
            </g>
          )}
        </SkyFigure>
      </FigureRegion>
      {cards.card}
    </>
  );
});

/** Stacked, the open duel's room moves every row beneath it, so when another opens the page scrolls as far as the rows in view would move and they hold still: the tapped row, else the first row on screen; with every row above the screen, the browser's scroll anchoring already holds the page beneath. `hits` goes on the rows' hit group, whose place on screen finds the rows in view, and `tap` names the row a tap opens. */
function useHeldRows(now: Placement) {
  const hits = useRef<SVGGElement>(null);
  const tapped = useRef<number | null>(null);
  const placed = useRef<Placement | null>(null);
  useLayoutEffect(() => {
    const before = placed.current;
    placed.current = now;
    const row = tapped.current;
    tapped.current = null;
    if (
      before == null ||
      before.open === now.open ||
      before.order !== now.order ||
      before.rowHeight !== now.rowHeight
    )
      return;
    const screen = hits.current?.getScreenCTM();
    if (screen == null) return;
    const anchor = row ?? before.tops.findIndex((rowTop) => screen.f + screen.d * rowTop >= 0);
    const shift = anchor < 0 ? 0 : now.tops[anchor]! - before.tops[anchor]!;
    if (shift !== 0) window.scrollBy({ top: screen.d * shift, behavior: "instant" });
  });
  return {
    hits,
    tap: (row: number) => {
      tapped.current = row;
    },
  };
}

type BoutPlace = {
  duel: Duel;
  left: number;
  top: number;
  width: number;
  /** The height the bout's rows share, which they pass only where they would sit closer than the least. */
  box: number;
  /** A row's height at most. */
  row: number;
};

/** Where the pointed duel's marks sit, as two lists meeting at the centre, each model's leads on its own side, largest first, so each side's length is its score: a benchmark's chip and name against the centre, and under the name that side's model's result and a line as long as the lead. The duel is scaled to its own longest lead, so its lines fill the bout whichever duel is pointed. */
function boutShape(place: BoutPlace) {
  const { duel, left, top, width, box, row } = place;
  const spine = left + width / 2;
  const longest = Math.max(1, ...duel.leads.map(({ points }) => Math.abs(points)));
  const resultRoom =
    RESULT.gap +
    Math.max(
      ...duel.leads
        .flatMap((lead) => [lead.own, lead.theirs])
        .map((value) => value.toFixed(1).length),
    ) *
      RESULT.perChar;
  const nameStart = LABEL.axisGap + DOMAIN_TILE.size + LABEL.chipGap;
  const nameRoom = width / 2 - nameStart;
  const perPoint = Math.max(0, nameRoom - resultRoom - LEAD.room) / longest;
  const rows = Math.max(1, duel.ahead.length, duel.behind.length);
  const step = clamp(box / rows, BOUT_ROW.least, row);
  // Where rows sit close, a name draws nearer its own result, so it never reads as the one above's.
  const rise = Math.min(LABEL.rise, step / 2 - LABEL.rise);
  const tile = Math.min(DOMAIN_TILE.size, step - 2);
  const side = (model: ChartRow, leads: Lead[], right: boolean, result: (lead: Lead) => number) => {
    const chip = right ? spine + LABEL.axisGap : spine - LABEL.axisGap - tile;
    const column = right ? spine + nameStart : spine - nameStart;
    const start = right ? column + resultRoom : column - resultRoom;
    return {
      model,
      right,
      color: providerChartColor(model.provider),
      chip,
      name: right ? chip + tile + LABEL.chipGap : chip - LABEL.chipGap,
      column,
      leads: leads.map((lead, index) => {
        const length = Math.abs(lead.points) * perPoint;
        const centre = top + BOUT_HEAD + (index + 0.5) * step;
        return {
          lead,
          result: result(lead),
          centre,
          y: centre + rise,
          start,
          end: right ? start + length : start - length,
        };
      }),
    };
  };
  return {
    duel,
    left,
    top,
    width,
    spine,
    // A name has its whole side, and a longer one is squeezed into it.
    nameRoom,
    height: BOUT_HEAD + rows * step,
    step,
    rise,
    tile,
    // The row's model takes the left, as the readout names it first, and its opponent the right, each beside its own results.
    sides: [
      side(duel.row, duel.ahead, false, ({ own }) => own),
      side(duel.opponent, duel.behind, true, ({ theirs }) => theirs),
    ],
  };
}

type BoutShape = ReturnType<typeof boutShape>;

/** `to` with each line on its way from the length its place on that side had in `from`, and out from its result where it had none. */
function stretch(
  from: BoutShape | null | undefined,
  to: BoutShape | undefined,
  share: number,
): BoutShape | undefined {
  return (
    to && {
      ...to,
      sides: to.sides.map((side, at) => ({
        ...side,
        leads: side.leads.map((lead, place) => {
          const before = from?.sides[at]?.leads[place];
          const reach = before == null ? 0 : Math.abs(before.end - before.start);
          return {
            ...lead,
            end: mix(lead.start + (side.right ? reach : -reach), lead.end, share),
          };
        }),
      })),
    }
  );
}

/** Each light is one shared benchmark. Wins run in from opposite ends in list order, with tied results left neutral and a gap separating even two models from the same lab. */
function BoutScore({ shape, openLead }: { shape: BoutShape; openLead: string | undefined }) {
  const { duel, left, top, width, sides } = shape;
  const gap = 10;
  const pitch = (width - gap) / duel.leads.length;
  const nameWidth = width / 2 - 57;
  const room = Math.floor(nameWidth / NAME.perChar);
  return (
    <g transform={`translate(${left} ${top})`}>
      {sides.map(({ model, right, leads }) => {
        const logo = providerLogo(model.provider);
        return (
          <g key={model.key}>
            <PlotLogo href={logo} x={right ? width - 14 : 0} y={9} />
            <text
              className={graphs.rowName}
              x={right ? width - 20 : 20}
              y={20}
              textLength={model.name.length > room ? nameWidth : undefined}
              lengthAdjust="spacingAndGlyphs"
              textAnchor={right ? "end" : "start"}
            >
              {clippedName(model.name, room + 4)}
            </text>
            <text
              className={styles.score}
              x={width / 2 + (right ? 11 : -11)}
              y={24}
              textAnchor={right ? "start" : "end"}
            >
              {leads.length}
            </text>
          </g>
        );
      })}
      <text className={graphs.plotNote} x={width / 2} y={19} textAnchor="middle">
        –
      </text>
      {duel.leads.map(({ benchmark, points }, index) => {
        const provider = points > 0 ? duel.row.provider : duel.opponent.provider;
        const color = points === 0 ? "var(--chart-axis-tick)" : providerChartColor(provider);
        const x = index * pitch + (points > 0 ? 0 : points < 0 ? gap : gap / 2);
        return (
          <g
            key={benchmark.key}
            className={styles.segment}
            data-open={openLead === benchmark.key || undefined}
            style={{ color }}
          >
            <line x1={x} x2={x + pitch} y1={40} y2={40} stroke="currentColor" />
            <circle cx={x + pitch / 2} cy={40} r={openLead === benchmark.key ? 4 : 2.4} />
          </g>
        );
      })}
    </g>
  );
}

/** A bout's text and marks over the sky, which draws its lines beneath and its stars: each side's model heads its list under its logo and name, beside each benchmark's name its model's result reads as Compare prints it, and past each line's star its lead reads as that side's margin. A row answers the pointer, a tap, and the keyboard by asking for its benchmark's card. */
function Bout({
  shape,
  openLead,
  onLead,
  onLeadEnd,
}: {
  shape: BoutShape;
  /** The key of the benchmark whose card is open, whose row stays lit. */
  openLead: string | undefined;
  onLead: HeaderTooltipHandler<string>;
  onLeadEnd: HeaderTooltipEnd;
}) {
  const area = useRef<SVGRectElement>(null);
  const { left, top, width, height, spine, nameRoom, step, rise, tile, sides } = shape;
  // The card goes beside the whole duel, so it covers neither side's rows.
  const ask: HeaderTooltipHandler<string> = (event, key) =>
    onLead(event, key, area.current ?? undefined);
  return (
    <g>
      {/* The duel's whole area keeps the pick, so a click between its lines is not a click elsewhere. */}
      <rect ref={area} x={left} y={top} width={width} height={height} fill="transparent" />
      <BoutScore shape={shape} openLead={openLead} />
      {sides.map(({ model, color, right, chip, name, column, leads }) => {
        const anchor = right ? "start" : "end";
        return (
          <g key={model.key}>
            {leads.map(({ lead, result, centre, y, end }) => (
              <g
                key={lead.benchmark.key}
                className={styles.lead}
                data-open={openLead === lead.benchmark.key || undefined}
              >
                <rect
                  className={styles.leadBack}
                  x={right ? spine : left}
                  y={centre - step / 2}
                  width={width / 2}
                  height={step}
                />
                <DomainTile
                  domain={topDomain(lead.benchmark)}
                  x={chip}
                  y={centre - tile / 2}
                  size={tile}
                />
                <text
                  className={graphs.axisLabel}
                  x={name}
                  y={centre - rise}
                  dy="0.34em"
                  textAnchor={anchor}
                  textLength={
                    lead.benchmark.label.length * LABEL.perChar > nameRoom ? nameRoom : undefined
                  }
                  lengthAdjust="spacingAndGlyphs"
                >
                  {lead.benchmark.label}
                </text>
                <text className={graphs.plotValue} x={column} y={y} dy="0.34em" textAnchor={anchor}>
                  {result.toFixed(1)}
                </text>
                <StarMark cx={end} cy={y} color={color} />
                <text
                  className={graphs.plotValue}
                  x={right ? end + LEAD.gap : end - LEAD.gap}
                  y={y}
                  dy="0.34em"
                  textAnchor={anchor}
                >
                  {formatLead(Math.abs(lead.points))}
                </text>
                <rect
                  className={styles.leadHit}
                  x={right ? spine : left}
                  y={centre - step / 2}
                  width={width / 2}
                  height={step}
                  tabIndex={0}
                  role="img"
                  aria-label={`${lead.benchmark.label} benchmark`}
                  onMouseEnter={(event) => ask(event, lead.benchmark.key)}
                  onFocus={(event) => ask(event, lead.benchmark.key)}
                  onMouseLeave={onLeadEnd}
                  onBlur={onLeadEnd}
                />
              </g>
            ))}
          </g>
        );
      })}
    </g>
  );
}

/** Each lead's trail beneath the sky's stars, from where its names or results end out to the star at its far end, in its side's lab colour; a near-zero lead's line hides under its star. */
function BoutLines({ shape }: { shape: BoutShape }) {
  return shape.sides.map(({ model, color, leads }) => (
    <g key={model.key}>
      {leads.map(({ lead, y, start, end }) => (
        <Trail key={lead.benchmark.key} from={start} to={end} y={y} color={color} />
      ))}
    </g>
  ));
}

// A benchmark labelled with several domains shows the one holding its largest share.
function topDomain(benchmark: ChartBenchmark): BenchmarkDomain {
  return (Object.entries(benchmark.shares) as [BenchmarkDomain, number][]).reduce((best, entry) =>
    entry[1] > best[1] ? entry : best,
  )[0];
}

// One decimal, as the leaderboard prints results and Compare their gaps.
function formatLead(points: number): string {
  return `${points > 0 ? "+" : points < 0 ? "−" : ""}${Math.abs(points).toFixed(1)}`;
}

/** The duel from the row's model's side: its record against the opponent, its median lead, and how many benchmarks they share. */
function duelReadout(duel: Duel) {
  const { row, opponent, leads, ahead, behind } = duel;
  // A duel has at least `MIN_SHARED` leads, so the median exists.
  const middle = medianOfFinite(leads.map(({ points }) => points))!;
  return {
    name: row.name,
    logo: providerLogo(row.provider),
    detail: [`vs ${opponent.name}`],
    figures: [
      {
        value: `${ahead.length}–${behind.length}`,
        label: outcome(duel),
      },
      { value: formatLead(middle), label: { full: "median lead", short: "median" } },
      { value: String(leads.length), label: { full: "shared benchmarks", short: "shared" } },
    ],
  };
}
