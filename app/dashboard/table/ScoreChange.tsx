/** One update of a model variant, as the leaderboard's change cell and the model sheet's history show it: the scores it moved, each with the scoring changes and the variant's own inputs behind it. */

import type { CSSProperties, ReactNode } from "react";

import { groupBy } from "../../../src/model-atlas/runtime";
import type {
  ModelAtlasInputChange,
  ModelAtlasModel,
  ModelAtlasScoreChange,
  ModelAtlasScoreKey,
  ModelAtlasScoreMove,
  ModelAtlasScoringChange,
} from "../../../src/model-atlas/stats/types";
import { UNSPECIFIED_EFFORT } from "../shared/model-filters";
import { benchmarkMetricColumns } from "./column-registry";
import { scoreColumnsByKey } from "./Columns";
import {
  formatCompactNumber,
  formatCost,
  formatDashboardMetric,
  formatRefreshDate,
  formatScore,
} from "./format";

type InputKind = ModelAtlasInputChange["kind"];

/** The scores an input's kind alone decides; a result or token amount carries its own, since its benchmark decides them. */
const KIND_SCORES: Partial<Record<InputKind, readonly ModelAtlasScoreKey[]>> = {
  task_cost: ["value"],
  task_time: ["speed"],
  provider_price: ["value"],
  provider_speed: ["speed"],
  provider_latency: ["speed"],
};

const TASK_METRIC_NAMES: Partial<Record<InputKind, string>> = {
  task_cost: "cost",
  task_time: "time",
  task_tokens: "tokens",
};

/** Every score the update moved, headline first; payloads published before update-level fields, and browser copies of them, carry the headline move alone. */
export function changeScores(change: ModelAtlasScoreChange): readonly ModelAtlasScoreMove[] {
  return change.scores ?? [change];
}

export function changeShortDate(change: ModelAtlasScoreChange): string {
  return formatRefreshDate(change.refresh_id, "short");
}

/** The headline score's move, or what the update did to it when its score number held. */
export function headlineMove(change: ModelAtlasScoreChange): string {
  if (change.score_delta == null) {
    return change.rank_after === 1 ? "new #1" : "new";
  }
  if (change.score_delta !== 0) {
    return signedDelta(change.score_delta);
  }
  if (
    change.rank_before != null &&
    change.rank_after != null &&
    change.rank_before !== change.rank_after
  ) {
    return `#${change.rank_before}→#${change.rank_after}`;
  }
  return "support";
}

export type MoveDirection = "up" | "down" | "new";

export function moveDirection(move: Pick<ModelAtlasScoreMove, "score_delta">): MoveDirection {
  return move.score_delta == null ? "new" : move.score_delta < 0 ? "down" : "up";
}

export function scoreChangeSummary(model: ModelAtlasModel, change: ModelAtlasScoreChange): string {
  return `${changeEntry(model, change) ?? "Updated"} on ${formatRefreshDate(change.refresh_id)}.`;
}

/** How the update added the variant to Atlas, or null for an update to a variant already listed. */
export function changeEntry(model: ModelAtlasModel, change: ModelAtlasScoreChange): string | null {
  if (change.entry === "model") {
    return "Added to Atlas";
  }
  if (change.entry === "variant") {
    return `Added as a new ${model.reasoning_effort ?? UNSPECIFIED_EFFORT} effort`;
  }
  // Entries logged before entry kinds were stored show only as scores with no earlier value.
  return changeScores(change).every(({ score_before }) => score_before == null) ? "Added" : null;
}

/** The update's scores as a ledger, then what it recorded behind them. */
export function ScoreChangeDetails({ change }: { change: ModelAtlasScoreChange }) {
  return (
    <div className="score-change">
      <ScoreLedger moves={changeScores(change)} />
      {change.entry == null ? <ChangeReasons change={change} /> : null}
    </div>
  );
}

function ScoreLedger({ moves }: { moves: readonly ModelAtlasScoreMove[] }) {
  // An update that moved no rank or no support leaves that column out.
  const ranked = moves.some(({ rank_before, rank_after }) => rank_before !== rank_after);
  const supported = moves.some(
    ({ confidence_before, confidence_after }) => confidence_before !== confidence_after,
  );
  return (
    <ul
      className="score-change-ledger"
      style={{ "--columns": String(2 + Number(ranked) + Number(supported)) } as CSSProperties}
    >
      {ranked || supported ? (
        <li aria-hidden="true">
          <span />
          {ranked ? <small>Rank</small> : null}
          {supported ? <small>Support</small> : null}
        </li>
      ) : null}
      {moves.map((move) => (
        <li data-direction={moveDirection(move)} key={move.dimension}>
          <span className="score-change-name">{scoreColumnsByKey[move.dimension].name}</span>
          {ranked ? (
            <span>
              <span className="visually-hidden">Rank </span>
              <Step before={move.rank_before} after={move.rank_after} prefix="#" />
            </span>
          ) : null}
          {supported ? (
            <span>
              <span className="visually-hidden">Support </span>
              <Step before={move.confidence_before} after={move.confidence_after} suffix="%" />
            </span>
          ) : null}
          <span>
            {move.score_before == null ? null : (
              <>
                {formatScore(move.score_before)}
                <Arrow />
              </>
            )}
            <strong>{formatScore(move.score_after)}</strong>
          </span>
          <span className="score-change-delta">
            {move.score_delta == null ? "new" : signedDelta(move.score_delta)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A whole-number step with its unit written once: 108 to 104 ranks reads `#108 → 104`. */
function Step({
  before,
  after,
  prefix,
  suffix,
}: {
  before: number | null;
  after: number | null;
  prefix?: string;
  suffix?: string;
}) {
  if (after == null) return "-";
  return (
    <>
      {prefix}
      {before == null || before === after ? null : (
        <>
          {before}
          <Arrow />
        </>
      )}
      {after}
      {suffix}
    </>
  );
}

function Arrow() {
  return <span className="score-change-arrow">→</span>;
}

/** `scores` are the moved scores a reason bears on, in the ledger's order. */
type Reason = { key: string; scores: readonly ModelAtlasScoreKey[]; row: ReactNode };

function ChangeReasons({ change }: { change: ModelAtlasScoreChange }) {
  const moved = changeScores(change).map(({ dimension }) => dimension);
  const scoringReasons = scoringChangeReasons(change.scoring_changes ?? [], moved);
  const reasons = [...scoringReasons, ...inputReasons(change.inputs ?? [], moved)];
  const groups = [...groupBy(reasons, ({ scores }) => scoreNames(scores))].sort(
    ([, [left]], [, [right]]) => moved.indexOf(left!.scores[0]!) - moved.indexOf(right!.scores[0]!),
  );
  const unexplained = moved.filter(
    (score) => !reasons.some(({ scores }) => scores.includes(score)),
  );
  // One group that bears on every moved score needs no heading beneath the ledger that names them.
  const headed = groups.length > 1 || groups[0]?.[1][0]?.scores.length !== moved.length;
  return (
    <div className="score-change-reasons">
      {change.methodology_changed && scoringReasons.length === 0 ? (
        <p className="score-change-note">The scoring method changed in this update.</p>
      ) : null}
      {groups.map(([title, rows]) => (
        <section className="score-change-group" key={title}>
          {headed ? <h4 className="score-change-group-title">{title}</h4> : null}
          <ul>
            {rows.map(({ key, row }) => (
              <li className="score-change-reason" key={key}>
                {row}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {change.inputs == null ? (
        <p className="score-change-note">
          This update predates input tracking, so the inputs behind it are not listed.
        </p>
      ) : reasons.length === 0 ? (
        <p className="score-change-note">
          Nothing of this model&apos;s own changed behind these scores
          {change.inputs.length === 0 && !change.methodology_changed
            ? "; other models' new results moved them."
            : "."}
        </p>
      ) : unexplained.length === 0 ? null : (
        <p className="score-change-note">
          Nothing of this model&apos;s own changed behind {scoreNames(unexplained)}.
        </p>
      )}
    </div>
  );
}

/** One row per benchmark and change, over every moved score it bears on. */
function scoringChangeReasons(
  changes: readonly ModelAtlasScoringChange[],
  moved: readonly ModelAtlasScoreKey[],
): Reason[] {
  const rows = groupBy(
    changes.filter(({ dimension }) => moved.includes(dimension)),
    (change) => `${change.key}:${formatScoringChange(change)}`,
  );
  return [...rows].map(([key, changed]) => ({
    key,
    scores: moved.filter((score) => changed.some(({ dimension }) => dimension === score)),
    row: <ReasonRow label={changed[0]!.label} value={formatScoringChange(changed[0]!)} />,
  }));
}

/** Inputs that fed no moved score are left out, since they explain none of the numbers above them. */
function inputReasons(
  inputs: readonly ModelAtlasInputChange[],
  moved: readonly ModelAtlasScoreKey[],
): Reason[] {
  return [...groupBy(inputs, sharedChangeKey)].flatMap(([key, shared]) => {
    const [input] = shared;
    const fed = input!.scores ?? KIND_SCORES[input!.kind] ?? [];
    const scores = moved.filter((score) => fed.includes(score));
    return scores.length === 0
      ? []
      : [
          {
            key,
            scores,
            row:
              shared.length === 1 ? (
                <ChangedInput input={input!} />
              ) : (
                <SharedInput inputs={shared} />
              ),
          },
        ];
  });
}

/** Per-task amounts that moved by one percentage share a key and read as one row: a publisher's times all move together when only its measured speed did. */
function sharedChangeKey({ kind, key, scores, before, after }: ModelAtlasInputChange): string {
  return JSON.stringify(
    TASK_METRIC_NAMES[kind] == null ? [kind, key] : [kind, scores, formatShare(before, after)],
  );
}

function SharedInput({ inputs }: { inputs: readonly ModelAtlasInputChange[] }) {
  const { kind, before, after } = inputs[0]!;
  return (
    <ReasonRow
      label={`Per-task ${TASK_METRIC_NAMES[kind]} on ${inputs.length} benchmarks`}
      value={formatShare(before, after)}
    />
  );
}

function ReasonRow({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <>
      <span className="score-change-reason-label">{label}</span>
      <span className="score-change-reason-value">{value}</span>
    </>
  );
}

function scoreNames(scores: readonly ModelAtlasScoreKey[]): string {
  return scores.map((score) => scoreColumnsByKey[score].name).join(", ");
}

function ChangedInput({ input }: { input: ModelAtlasInputChange }) {
  const metric = input.kind === "provider_speed" ? "tok/s" : TASK_METRIC_NAMES[input.kind];
  return (
    <ReasonRow
      label={
        <>
          {input.label}
          {metric == null ? null : <small> {metric}</small>}
          {input.versions == null ? null : (
            <small>
              {" "}
              v{input.versions.before}
              <Arrow />v{input.versions.after}
            </small>
          )}
        </>
      }
      value={
        input.before == null ? (
          <>
            <small>new</small> {formatInput(input, input.after)}
          </>
        ) : input.after == null ? (
          <>
            <small>
              <s>{formatInput(input, input.before)}</s> removed
            </small>
          </>
        ) : (
          <>
            <small>
              {formatInput(input, input.before)}
              <Arrow />
            </small>
            {formatInput(input, input.after)}
          </>
        )
      }
    />
  );
}

function formatScoringChange({ before, after }: ModelAtlasScoringChange): string {
  return before == null
    ? "now counts"
    : after == null
      ? "no longer counts"
      : `weight ${formatAllocation(before)} → ${formatAllocation(after)}`;
}

function formatAllocation(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function formatInput(input: ModelAtlasInputChange, value: number | null): string {
  switch (input.kind) {
    case "result": {
      const column = benchmarkMetricColumns.find(({ benchmark }) => benchmark === input.key);
      return column == null ? formatSignificant(value) : formatDashboardMetric(value, column);
    }
    case "task_cost":
      return formatCost(value);
    case "task_time":
      return formatTaskTime(value);
    case "task_tokens":
      return formatCompactNumber(value);
    case "provider_price":
      return `${formatCost(value)}/M`;
    case "provider_speed":
      return value == null ? "-" : value.toFixed(1);
    case "provider_latency":
      return formatLatency(value);
    default:
      input.kind satisfies never;
      return "-";
  }
}

// Inputs are reported when they differ at three significant digits, so latencies keep two decimals.
function formatLatency(value: number | null): string {
  return value == null ? "-" : `${value.toFixed(value < 10 ? 2 : 1)}s`;
}

// Long task times show three significant digits in minutes or hours, the precision the log compares them at.
function formatTaskTime(value: number | null): string {
  if (value == null || value < 600) return formatLatency(value);
  return value < 3600 ? `${(value / 60).toPrecision(3)}m` : `${(value / 3600).toPrecision(3)}h`;
}

function formatSignificant(value: number | null): string {
  return value == null ? "-" : String(Number(value.toPrecision(3)));
}

/** The change between two amounts to a tenth of a percent: 151.4 and 153.7 read as `+1.5%`. */
function formatShare(before: number | null, after: number | null): string {
  return before == null
    ? "new"
    : after == null
      ? "removed"
      : `${signedDelta((after / before - 1) * 100)}%`;
}

export function signedDelta(value: number): string {
  return `${value > 0 ? "+" : value < 0 ? "−" : "±"}${Math.abs(value).toFixed(1)}`;
}
