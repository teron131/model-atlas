/** The benchmark card shared by the table, Duels and model sheets: the source's leaders stand on a lit edge that falls away through every other result in view, over the benchmark's labels and the scores it counts toward. */

import { useLayoutEffect, useMemo, useState } from "react";

import { clamp01, inverseCurve, monotoneCurve } from "../../../src/model-atlas/math-utils";
import { DomainShareBar, usePointed } from "../../shared/ShareBar";
import { Horizon } from "../graphs/plot/Horizon";
import type { ScreenPoint } from "../graphs/plot/Primitives";
import { clippedName, EdgeBar, QUIET } from "../graphs/plot/RowChart";
import { MUTED_EDGE_STAR_GLOW } from "../graphs/plot/sky-renderer";
import { type FigureStar, StarMarks } from "../graphs/plot/SkyFigure";
import { SkyPlot } from "../graphs/plot/SkyPlot";
import type { BenchmarkTooltipFacts, BenchmarkTooltipLeaders } from "./tooltips";

import graphs from "../graphs/graphs.module.css";

export function BenchmarkHeading({
  title,
  facts,
}: {
  title: string;
  facts: BenchmarkTooltipFacts;
}) {
  const { version } = facts;
  return (
    <span className="benchmark-tooltip-title">
      {title}
      {version != null && <span className="benchmark-tooltip-version">v{version}</span>}
    </span>
  );
}

export function BenchmarkDetails({
  title,
  body,
  facts,
}: {
  title: string;
  body: string;
  facts: BenchmarkTooltipFacts;
}) {
  const { details, group, weights, domains, coverage, leaders, cachedSince } = facts;
  const results =
    coverage.total === 0
      ? `No ${coverage.unit} in current view`
      : `${coverage.observed} of ${coverage.total} ${coverage.unit}`;
  return (
    <div className="benchmark-tooltip">
      <p className="column-tooltip-body">{body}</p>
      <dl className="benchmark-tooltip-details">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        {leaders?.standardErrorLabel != null && (
          <div>
            <dt>Standard error</dt>
            <dd>±{leaders.standardErrorLabel}</dd>
          </div>
        )}
      </dl>
      {leaders?.rescaled && (
        <p className="benchmark-tooltip-note">Atlas scales these source scores to 0–100%.</p>
      )}
      {cachedSince != null && (
        <p className="benchmark-tooltip-alert">
          Couldn't refresh the source; showing results fetched {cachedSince}.
        </p>
      )}
      {leaders == null ? (
        <p className="benchmark-tooltip-note">{results}</p>
      ) : (
        <LeadersEdge benchmark={title} leaders={leaders} results={results} />
      )}
      {domains.length > 0 && <DomainShareBar domains={domains} />}
      <p className="benchmark-tooltip-foot">
        {weights != null && <WeightsLine weights={weights} />}
        <span className="benchmark-tooltip-class">{GROUP_NAMES[group]}</span>
      </p>
    </div>
  );
}

const GROUP_NAMES: Record<BenchmarkTooltipFacts["group"], string> = {
  frontier: "Frontier",
  indexes: "Index",
  baseline: "Baseline",
};

/** The two capability scores a benchmark's weight splits between. Each `key` also names its colour in globals.css, `--capability-KEY`. */
export const CAPABILITIES = [
  { key: "intelligence", name: "Intelligence" },
  { key: "agentic", name: "Agentic" },
] as const;

/** A benchmark that counts toward one score alone needs no figure. */
function WeightsLine({ weights }: { weights: NonNullable<BenchmarkTooltipFacts["weights"]> }) {
  const counted = CAPABILITIES.filter(({ key }) => weights[key] > 0);
  if (counted.length === 0) return <span>Counts toward no score directly</span>;
  return (
    <span>
      Counts toward{" "}
      {counted.map(({ key, name }, index) => (
        <span key={key}>
          {index > 0 && " and "}
          <strong>{counted.length === 1 ? name : `${name} ${formatWeight(weights[key])}`}</strong>
        </span>
      ))}
    </span>
  );
}

// The leaders' stars outshine their bars and the rim's own light. The first row leaves room for the rays above its star, which the card's stylesheet lays over the facts' last line.
const LEADER_SCALE = 1.6;
// Leaders stand one to a row, and every other result crowds into the fall below them.
const ROW = { first: 38, step: 27 };
const FALL = { height: 92, power: 0.8 };
const FOOT = 34;
// The edge leaves the card's side this far above the first leader, and its light starts a little above that.
const ENTRY = 62;
const LIGHT_LEAD = 14;
// The strongest result stands this far inside the card's side.
const SIDE = 34;
// A phone's card draws its stars smaller and cuts a long name sooner.
const COMPACT_WIDTH = 420;
// The rows' type, `leaders-value` and `leaders-name` in globals.css, advances about this much a character.
const VALUE_ADVANCE = 7.8;
const NAME_ADVANCE = 7.4;
const NAME_CHARACTERS = { compact: 18, wide: 24 };
// Room between a row's text and its star, and between the note under the rows and the edge.
const CLEARANCE = 26;
const NOTE = { first: 25, step: 17, advance: 6.4 };
// The fall is drawn through this many of its results, since a line through every one would shiver.
const FALL_KNOTS = 7;

/**
 * Places the leaders and the field on one linear scale of the benchmark's results.
 * The scale starts as far left as the text allows: every leader stands clear of its own name and the fall clear of the note, even where the runner-up reaches a sixth of the best result.
 */
function layoutEdge(
  { stars, field }: BenchmarkTooltipLeaders,
  { width, inset, note }: { width: number; inset: number; note: number },
) {
  const valueWidth = Math.max(...stars.map((star) => star.valueLabel.length)) * VALUE_ADVANCE;
  const nameX = inset + valueWidth + 14;
  const characters = NAME_CHARACTERS[width < COMPACT_WIDTH ? "compact" : "wide"];
  const rows = stars.map((star, index) => {
    const label = clippedName(star.name, characters);
    return {
      ...star,
      label,
      y: ROW.first + index * ROW.step,
      end: nameX + label.length * NAME_ADVANCE,
    };
  });
  const last = rows.at(-1)!;
  const high = rows[0]!.value;
  const fall = field.filter((result) => result.value < last.value);
  const low = fall.at(-1)?.value ?? last.value;
  const share = (value: number) => (high === low ? 1 : clamp01((value - low) / (high - low)));
  const fallY = (index: number) => last.y + ((index + 1) / fall.length) ** FALL.power * FALL.height;
  const besideNote = fall
    .filter((_, index) => fallY(index) <= last.y + NOTE.first + NOTE.step + 8)
    .at(-1);
  // Each result the text stands beside, and where that text ends.
  const beside = [...rows, ...(besideNote == null ? [] : [{ ...besideNote, end: inset + note }])];
  const right = width - SIDE;
  const left = Math.max(
    inset,
    ...beside.flatMap(({ value, end }) => {
      const at = share(value);
      return at === 1 ? [] : [(end + CLEARANCE - at * right) / (1 - at)];
    }),
  );
  const x = (value: number) => left + share(value) * (right - left);
  const leaders = rows.map((row) => ({ ...row, x: x(row.value) }));
  const stride = Math.max(1, Math.round(fall.length / FALL_KNOTS));
  const edge: ScreenPoint[] = [
    ...leaders,
    ...fall.flatMap(({ value }, index) =>
      index % stride === stride - 1 || index === fall.length - 1
        ? [{ x: x(value), y: fallY(index) }]
        : [],
    ),
  ];
  const foot = edge.at(-1)!.y;
  const edgeX = monotoneCurve(edge.map((point) => [point.y, point.x]));
  const edgeY = inverseCurve(edgeX, { from: ROW.first, to: foot });
  return {
    nameX,
    leaders,
    edge,
    field: field.map(({ key, value, color }) => ({
      key,
      color,
      x: x(value),
      y: edgeY(x(value)),
    })),
    noteY: last.y + NOTE.first,
    height: Math.round(last.y + (fall.length === 0 ? 0 : FALL.height) + FOOT),
  };
}

/** The card's lit edge: a row for each leader, with its star where the row meets the edge, then every other result in view on the fall beneath them. */
function LeadersEdge({
  benchmark,
  leaders,
  results,
}: {
  benchmark: string;
  leaders: BenchmarkTooltipLeaders;
  results: string;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 460, inset: 22 });
  const [pointed, pointing] = usePointed();
  // The stage reaches the card's sides with a negative margin, which is therefore also its text's inset.
  useLayoutEffect(() => {
    if (host == null) return;
    const measure = () => {
      if (host.clientWidth === 0) return;
      setSize({
        width: host.clientWidth,
        inset: -parseFloat(getComputedStyle(host).marginLeft),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [host]);
  const { width, inset } = size;
  const notes = [
    results,
    ...(leaders.lowestLabel == null ? [] : [`down to ${leaders.lowestLabel}`]),
  ];
  const note = Math.max(...notes.map((line) => line.length)) * NOTE.advance;
  const plot = useMemo(
    () => layoutEdge(leaders, { width, inset, note }),
    [leaders, width, inset, note],
  );
  const from = ROW.first - ENTRY;
  const stars: FigureStar[] = [
    ...plot.field.map((star) => ({
      ...star,
      role: "star" as const,
      glow: 1,
      scale: 0.5,
      radius: 1.3,
    })),
    ...plot.leaders.map(({ name, x, y, color }, index) => ({
      key: name,
      x,
      y,
      color,
      role: index === 0 ? ("leader" as const) : ("frontier" as const),
      glow: pointed == null || pointed === name ? 1.15 : MUTED_EDGE_STAR_GLOW,
      scale: LEADER_SCALE,
      radius: 3.5,
    })),
  ];
  return (
    <div className={`benchmark-tooltip-edge ${graphs.chartTokens}`} ref={setHost}>
      <SkyPlot
        scene={{
          width,
          height: plot.height,
          bounds: { left: 0, right: width, top: 0, bottom: plot.height },
          altitude: false,
          stars,
          view: benchmark,
          flare: pointed,
          found: [],
          compact: width < COMPACT_WIDTH,
        }}
        horizon={
          <Horizon
            stars={plot.edge}
            from={from}
            within={{ left: 0, right: width, top: from - LIGHT_LEAD, bottom: plot.height }}
            view={benchmark}
            width={width}
          />
        }
        underlay={plot.leaders.map(({ name, end, x, y, color }) => (
          <EdgeBar
            key={name}
            from={end + 10}
            to={x}
            y={y}
            color={color}
            dimmed={pointed != null && pointed !== name}
          />
        ))}
      >
        <svg
          viewBox={`0 0 ${width} ${plot.height}`}
          role="img"
          aria-label={`Top ${plot.leaders.length}: ${plot.leaders
            .map(({ name, valueLabel }) => `${name} ${valueLabel}`)
            .join(", ")}. ${notes.join(", ")}.`}
        >
          {plot.leaders.map(({ name, label, valueLabel, y }) => (
            <g
              key={name}
              className={`leaders-row ${graphs.dims}`}
              opacity={pointed != null && pointed !== name ? QUIET.text : 1}
              {...pointing(name)}
            >
              {label !== name && <title>{name}</title>}
              <rect width={width} height={ROW.step} y={y - ROW.step / 2} fill="transparent" />
              <text className="leaders-value" x={inset} y={y} dy="0.35em">
                {valueLabel}
              </text>
              <text className="leaders-name" x={plot.nameX} y={y} dy="0.35em">
                {label}
              </text>
            </g>
          ))}
          {notes.map((line, index) => (
            <text
              key={line}
              className="leaders-note"
              x={inset}
              y={plot.noteY + index * NOTE.step}
              dy="0.35em"
            >
              {line}
            </text>
          ))}
          <StarMarks stars={stars} />
        </svg>
      </SkyPlot>
    </div>
  );
}

/** A weight fraction as a percent to one decimal, trailing zeros dropped: 0.25 → "25%", 0.123 → "12.3%". */
export function formatWeight(weight: number) {
  return `${Number((weight * 100).toFixed(1))}%`;
}
