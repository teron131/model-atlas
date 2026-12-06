"use client";

/** The leaderboard's display controls: a typed row limit that accepts any count within the row total rather than presets, and the Variants switch between one row per model and one per reasoning effort at the efforts the global filters choose. */

import { type SyntheticEvent, useEffect, useState } from "react";

import { VariantsSwitch } from "../graphs/GraphToggle";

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
  showVariants: boolean;
  onShowVariantsChange: (show: boolean) => void;
};

/** Commit a typed count on Enter or blur so editing a multi-digit value does not prematurely clamp its first digit; committing a cleared field restores the default count. */
export function DisplayControls({
  itemKind,
  maximum,
  value,
  onValueChange,
  showVariants,
  onShowVariantsChange,
}: DisplayControlsProps) {
  const [draft, setDraft] = useState(String(value));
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
      <VariantsSwitch
        checked={showVariants}
        label="Show table reasoning variants"
        title="One row per reasoning effort instead of one per model"
        className={styles.variants}
        onChange={onShowVariantsChange}
      />
    </fieldset>
  );
}
