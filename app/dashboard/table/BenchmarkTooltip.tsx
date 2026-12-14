/** The benchmark card shared by the table, Duels and model sheets shows source leaders against results in view, then coverage and scoring weights. */

import { type CSSProperties, useId, useMemo } from "react";

import { DomainShareBar, usePointedShare } from "../../shared/ShareBar";
import { modelTrails, monoWidth, RankCurve } from "../graphs/plot/Primitives";
import { clippedName } from "../graphs/plot/RowChart";
import type { BenchmarkTooltipFacts, BenchmarkTooltipLeaders } from "./tooltips";

import graphs from "../graphs/graphs.module.css";

const insetWidth = 332;
const trackLeft = 134;
const rowTop = 11;
const rowStep = 21;

export function BenchmarkHeading({
  title,
  facts,
}: {
  title: string;
  facts: BenchmarkTooltipFacts;
}) {
  const { version, group } = facts;
  return (
    <span className="benchmark-tooltip-head">
      <span className="column-tooltip-title">
        {title}
        {version != null && <span className="benchmark-tooltip-version">v{version}</span>}
      </span>
      {group != null && (
        <span className="benchmark-tooltip-class" data-group={group}>
          {group}
        </span>
      )}
    </span>
  );
}

export function BenchmarkDetails({ body, facts }: { body: string; facts: BenchmarkTooltipFacts }) {
  const { details, weights, domains, coverage, leaders, cachedSince } = facts;
  return (
    <>
      <p className="column-tooltip-body">{body}</p>
      {details.length > 0 && (
        <dl className="benchmark-tooltip-details">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {cachedSince != null && (
        <p className="benchmark-tooltip-alert">
          Couldn't refresh the source; showing results fetched {cachedSince}.
        </p>
      )}
      <div className="column-tooltip-rule" />
      {leaders != null && <LeadersInset leaders={leaders} />}
      <div className="benchmark-tooltip-block">
        <BlockLabel
          label="Coverage"
          value={
            coverage.total === 0
              ? `No ${coverage.unit} in current view`
              : `${coverage.observed} of ${coverage.total} ${coverage.unit} · ${Math.round((coverage.observed / coverage.total) * 100)}%`
          }
        />
        {coverage.total > 0 && (
          <div className="benchmark-tooltip-bar" data-kind="coverage">
            <span style={{ width: `${(coverage.observed / coverage.total) * 100}%` }} />
          </div>
        )}
      </div>
      {weights != null && <WeightsBlock weights={weights} />}
      {domains.length > 0 && (
        <div className="benchmark-tooltip-block">
          <BlockLabel label="Domains" />
          <DomainShareBar domains={domains} />
        </div>
      )}
    </>
  );
}

/** The two capability scores a benchmark's weight splits between, named and coloured alike wherever the split shows. */
export const CAPABILITIES = [
  { key: "intelligence", name: "Intelligence" },
  { key: "agentic", name: "Agentic" },
] as const;

function WeightsBlock({ weights }: { weights: NonNullable<BenchmarkTooltipFacts["weights"]> }) {
  const pointable = usePointedShare<(typeof CAPABILITIES)[number]["key"]>();
  return (
    <div className="benchmark-tooltip-block">
      {/* A benchmark with no direct score weight says so in words, which an empty bar would only obscure. */}
      {weights.intelligence + weights.agentic === 0 ? (
        <BlockLabel label="Weights" value="none" />
      ) : (
        <>
          <BlockLabel label="Weights" />
          <div className="benchmark-tooltip-bar">
            {CAPABILITIES.map(({ key }) => (
              <span
                key={key}
                data-capability={key}
                style={{ flexGrow: weights[key] }}
                {...pointable(key)}
              />
            ))}
          </div>
          <div className="benchmark-tooltip-bar-labels">
            {CAPABILITIES.map(({ key, name }) => (
              <span key={key} data-capability={key} {...pointable(key)}>
                {name} {formatWeight(weights[key])}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function BlockLabel({ label, value }: { label: string; value?: string }) {
  return (
    <div className="benchmark-tooltip-block-label">
      <span>{label}</span>
      {value != null && <span>{value}</span>}
    </div>
  );
}

/**
 * The curve uses the benchmark's full observed range, with a ±1 standard error bar where the source publishes one.
 * Beneath the rows, the field strip shares their scale, marking every result in view as a faint tick with the leaders lit among them, so each leader's star stands straight above its tick.
 */
function LeadersInset({ leaders }: { leaders: BenchmarkTooltipLeaders }) {
  const { range, rangeLabels, field, stars, spreadLabel, standardError, standardErrorLabel } =
    leaders;
  const point = usePointedShare<string>();
  const id = useId();
  const trails = useMemo(
    () =>
      modelTrails(
        id,
        stars.map((star) => star.color),
      ),
    [id, stars],
  );
  // A standard error of padding at each end keeps every error bar on the track.
  const padding = standardError ?? 0;
  const trackRight =
    insetWidth - Math.max(...stars.map((star) => monoWidth(star.valueLabel, "caption"))) - 14;
  const x = scale(range[0] - padding, range[1] + padding, trackLeft, trackRight);
  const points = stars.map((star, index) => ({ x: x(star.value), y: rowTop + index * rowStep }));
  const fieldY = rowTop + (stars.length - 1) * rowStep + 22;
  const height = fieldY + 20;
  const summary = [
    spreadLabel == null || stars.length < 2 ? null : `Top ${stars.length} spread ${spreadLabel}`,
    standardErrorLabel == null ? null : `±${standardErrorLabel} std. error`,
  ]
    .filter((part) => part != null)
    .join(" · ");
  return (
    <div className="benchmark-tooltip-block benchmark-tooltip-leaders">
      <BlockLabel label="Leaders" value={summary || undefined} />
      {leaders.rescaled && (
        <p className="benchmark-tooltip-scale">Atlas scales these source scores to 0–100%.</p>
      )}
      <svg
        className={graphs.chartTokens}
        viewBox={`0 0 ${insetWidth} ${height}`}
        role="img"
        aria-label={`Top ${stars.length}: ${stars
          .map((star) => `${star.name} ${star.valueLabel}`)
          .join(", ")}`}
      >
        {trails.defs}
        {points.length > 1 && (
          <RankCurve stars={points} start={trackLeft} top={0} bottom={fieldY - 10} />
        )}
        {stars.map((star, index) => {
          const { x: starX, y } = points[index]!;
          const name = clippedName(star.name, 18);
          return (
            <g
              key={star.name}
              className="leaders-row"
              style={{ "--star": star.color } as CSSProperties}
              {...point(star.name)}
            >
              {name !== star.name && <title>{star.name}</title>}
              <rect width={insetWidth} height={rowStep} y={y - rowStep / 2} fill="transparent" />
              <text className="leaders-name" x={0} y={y + 4}>
                {name}
              </text>
              <rect
                className="leaders-track"
                x={trackLeft}
                y={y - 0.5}
                width={starX - trackLeft}
                height={1}
                fill={trails.fills[index]}
                shapeRendering="crispEdges"
              />
              {standardError != null && (
                <path
                  className="leaders-error"
                  d={`M${x(star.value - standardError)},${y - 3}v6m0,-3H${x(star.value + standardError)}m0,-3v6`}
                />
              )}
              <circle className="leaders-star" cx={starX} cy={y} r={2.6} />
              <text className="leaders-value" x={insetWidth} y={y + 4} textAnchor="end">
                {star.valueLabel}
              </text>
            </g>
          );
        })}
        <text className="leaders-tick" x={0} y={fieldY + 4}>
          Results in view
        </text>
        <line className="leaders-axis" x1={trackLeft} x2={trackRight} y1={fieldY} y2={fieldY} />
        {field.map((value, index) => (
          <line
            className="leaders-field"
            key={index}
            x1={x(value)}
            x2={x(value)}
            y1={fieldY - 4}
            y2={fieldY + 4}
          />
        ))}
        {/* The strongest is drawn last, so it stays on top where leaders sit close together. */}
        {[...stars].reverse().map((star) => (
          <circle
            className="leaders-star"
            cx={x(star.value)}
            cy={fieldY}
            key={star.name}
            r={1.5}
            style={{ "--star": star.color } as CSSProperties}
            {...point(star.name)}
          />
        ))}
        <text className="leaders-tick" x={x(range[0])} y={fieldY + 19}>
          {rangeLabels[0]}
        </text>
        <text className="leaders-tick" x={x(range[1])} y={fieldY + 19} textAnchor="end">
          {rangeLabels[1]}
        </text>
      </svg>
    </div>
  );
}

function scale(low: number, high: number, left: number, right: number) {
  return (value: number) =>
    high === low ? (left + right) / 2 : left + ((value - low) / (high - low)) * (right - left);
}

/** A weight fraction as a percent to one decimal, trailing zeros dropped: 0.25 → "25%", 0.123 → "12.3%". */
export function formatWeight(weight: number) {
  return `${Number((weight * 100).toFixed(1))}%`;
}
