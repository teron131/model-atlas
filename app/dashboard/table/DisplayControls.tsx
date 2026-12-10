"use client";

/** The leaderboard's display controls: the table's typed row limit, which accepts any count within the row total rather than presets, and a pair of glyphs choosing the table or its columns drawn as bar panels. */

import { type CSSProperties, type SyntheticEvent, useEffect, useId, useState } from "react";

import styles from "./display-controls.module.css";

const MINIMUM_DISPLAY_ITEMS = 3;
const DEFAULT_DISPLAY_ITEMS = 50;

function clampDisplayLimit(limit: number, maximum: number): number {
  if (maximum <= 0) return 0;
  return Math.min(Math.max(Math.trunc(limit), Math.min(MINIMUM_DISPLAY_ITEMS, maximum)), maximum);
}

/** Clamp the rendered limit without discarding the user's requested value as filters change. */
export function useDisplayLimit(maximum: number): [number, (value: number) => void] {
  const [limit, setLimit] = useState(DEFAULT_DISPLAY_ITEMS);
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
    setSwitched(true);
    onShowBarsChange(bars);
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
        <label className={styles.limit} htmlFor="leaderboard-model-limit">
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

// Both views draw the same three stars, in rows for the table and atop falling bars for the bar panels, so the pair weighs the same and the shown one lights as the selection star.
const GLYPH_STARS = {
  table: [
    { x: 3.5, y: 4.5 },
    { x: 3.5, y: 9 },
    { x: 3.5, y: 13.5 },
  ],
  bars: [
    { x: 4, y: 4 },
    { x: 9, y: 8 },
    { x: 14, y: 11.5 },
  ],
};

/** A view's glyph: each star leads a line brightening toward it, a table row or a star's trail. */
function ViewGlyph({ view }: { view: "table" | "bars" }) {
  const id = useId();
  const ends =
    view === "table" ? { x1: 16.5, y1: 0, x2: 6, y2: 0 } : { x1: 0, y1: 16.5, x2: 0, y2: 4 };
  return (
    <svg className={styles.glyph} viewBox="0 0 18 18" aria-hidden="true">
      <linearGradient id={id} gradientUnits="userSpaceOnUse" {...ends}>
        <stop offset={0} className={styles.far} />
        <stop offset={1} className={styles.near} />
      </linearGradient>
      {GLYPH_STARS[view].map(({ x, y }, index) => (
        <g key={index}>
          {view === "table" ? (
            <line stroke={`url(#${id})`} x1={6.5} x2={16} y1={y} y2={y} />
          ) : (
            <line stroke={`url(#${id})`} x1={x} x2={x} y1={y + 2.4} y2={16} />
          )}
          <circle
            className={styles.star}
            cx={x}
            cy={y}
            r={1.6}
            style={{ "--i": index } as CSSProperties}
          />
        </g>
      ))}
    </svg>
  );
}
