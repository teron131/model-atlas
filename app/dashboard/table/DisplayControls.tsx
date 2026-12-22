"use client";

/** The leaderboard's display controls: the table's typed row limit, which accepts any count within the row total rather than presets, and a pair of glyphs choosing the table or its columns drawn as bar panels. */

import { type CSSProperties, type SyntheticEvent, useEffect, useId, useState } from "react";

import { crossfade } from "../graphs/GraphToggle";

import styles from "./display-controls.module.css";

const MINIMUM_DISPLAY_ITEMS = 3;
const DEFAULT_DISPLAY_ITEMS = 50;

function clampDisplayLimit(limit: number, maximum: number): number {
  if (maximum <= 0) return 0;
  return Math.min(Math.max(Math.trunc(limit), Math.min(MINIMUM_DISPLAY_ITEMS, maximum)), maximum);
}

/** Clamp the rendered limit without discarding the user's requested value as filters change. */
export function useDisplayLimit(maximum: number): [number, (value: number) => void] {
  const [limit, setLimit] = useState(maximum);
  return [clampDisplayLimit(limit, maximum), setLimit];
}

export type DisplayControlsProps = {
  itemKind: "models" | "variants";
  maximum: number;
  value: number;
  onValueChange: (value: number) => void;
  showBars: boolean;
  onShowBarsChange: (show: boolean) => void;
};

/** Commit a typed count on Enter or blur so editing a multi-digit value does not prematurely clamp its first digit; committing a cleared field restores the default count. */
export function DisplayControls({
  itemKind,
  maximum,
  value,
  onValueChange,
  showBars,
  onShowBarsChange,
}: DisplayControlsProps) {
  const [draft, setDraft] = useState(String(value));
  // The newly shown view's stars ignite only when the reader switches, not when the page opens.
  const [switched, setSwitched] = useState(false);
  const showView = (bars: boolean) => {
    if (bars === showBars) return;
    crossfade(() => {
      setSwitched(true);
      onShowBarsChange(bars);
    });
  };
  const minimum = Math.min(MINIMUM_DISPLAY_ITEMS, maximum);
  useEffect(() => setDraft(String(value)), [value]);
  const commit = (event: SyntheticEvent<HTMLInputElement>) => {
    const requested = event.currentTarget.valueAsNumber;
    const next = clampDisplayLimit(
      Number.isFinite(requested) ? requested : DEFAULT_DISPLAY_ITEMS,
      maximum,
    );
    setDraft(String(next));
    if (next !== value) onValueChange(next);
  };
  return (
    <fieldset className={styles.controls} data-capture-exclude>
      <legend className="visually-hidden">Leaderboard display</legend>
      {/* The bars choose their own models, so the row limit belongs to the table alone. */}
      {showBars ? null : (
        <label
          className={styles.limit}
          htmlFor="leaderboard-model-limit"
          title={`Keep the top ${itemKind} by Intelligence before sorting`}
        >
          <span>Top</span>
          <input
            id="leaderboard-model-limit"
            aria-label={`Top ${itemKind} to show`}
            type="number"
            min={minimum}
            max={maximum}
            step={1}
            value={draft}
            disabled={maximum === 0}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commit(event);
              }
              if (event.key === "Escape") setDraft(String(value));
            }}
          />
        </label>
      )}
      <div
        className={styles.views}
        data-switched={switched || undefined}
        role="group"
        aria-label="Show the leaderboard as"
      >
        <button
          type="button"
          aria-pressed={!showBars}
          aria-label="Table"
          title="Table"
          onClick={() => showView(false)}
        >
          <ViewGlyph view="table" />
        </button>
        <button
          type="button"
          aria-pressed={showBars}
          aria-label="Bars"
          title="Bars: each column as a panel ranking the chosen models"
          onClick={() => showView(true)}
        >
          <ViewGlyph view="bars" />
        </button>
      </div>
    </fieldset>
  );
}

// The table is a framed grid, a header over two rows and its model column ruled off, each row's star in that column; the bars are three ranked lines, each lit toward the star at its end, as the Bars view's rows are. The shown view's stars light as the selection star.
const TABLE = {
  left: 1,
  right: 17,
  top: 1.5,
  bottom: 16.5,
  header: 5.5,
  divider: 7.5,
  rows: [8.25, 13.75],
};
const BARS = {
  start: 1.5,
  gap: 2.4,
  lines: [
    { y: 4.5, star: 15.5 },
    { y: 9, star: 12 },
    { y: 13.5, star: 8.5 },
  ],
};

function ViewGlyph({ view }: { view: "table" | "bars" }) {
  const id = useId();
  if (view === "table") {
    const { left, right, top, bottom, header, divider, rows } = TABLE;
    const split = (rows[0]! + rows[1]!) / 2;
    return (
      <svg className={styles.glyph} viewBox="0 0 18 18" aria-hidden="true">
        <Fade id={id} from={right} to={left} />
        <g className={styles.grid} stroke={`url(#${id})`}>
          <rect x={left} y={top} width={right - left} height={bottom - top} rx={2} />
          <line x1={left} x2={right} y1={header} y2={header} />
          <line x1={left} x2={right} y1={split} y2={split} />
          <line x1={divider} x2={divider} y1={top} y2={bottom} />
        </g>
        {rows.map((y, index) => (
          <circle
            key={y}
            className={styles.star}
            cx={(left + divider) / 2}
            cy={y}
            r={1.5}
            style={{ "--i": index } as CSSProperties}
          />
        ))}
      </svg>
    );
  }
  return (
    <svg className={styles.glyph} viewBox="0 0 18 18" aria-hidden="true">
      {BARS.lines.map(({ y, star }, index) => {
        const line = `${id}-${index}`;
        return (
          <g key={y}>
            {/* Each line brightens toward its own star, so its gradient spans that line alone. */}
            <Fade id={line} from={BARS.start} to={star - BARS.gap} />
            <line stroke={`url(#${line})`} x1={BARS.start} x2={star - BARS.gap} y1={y} y2={y} />
            <circle
              className={styles.star}
              cx={star}
              cy={y}
              r={1.6}
              style={{ "--i": index } as CSSProperties}
            />
          </g>
        );
      })}
    </svg>
  );
}

/** A gradient along x from faint at `from` to bright at `to`, so a glyph's lines light toward its stars. */
function Fade({ id, from, to }: { id: string; from: number; to: number }) {
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={from} x2={to} y1={0} y2={0}>
      <stop offset={0} className={styles.far} />
      <stop offset={1} className={styles.near} />
    </linearGradient>
  );
}
