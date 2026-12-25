/** The Timeline chart's point shape, labels and axis ranges, including the family names shared by the chart response and the evidence relay. */

import {
  canonicalModelKey,
  withoutConfigurationLabel,
} from "../../../../src/model-atlas/identity/normalization";
import { historicalReleaseName } from "../../../../src/model-atlas/timeline/model-identity";
import type { HistoricalModel } from "../../../../src/model-atlas/timeline/schemas";
import { modelName } from "../../shared/model-display";

export const TIMELINE_CHART_PATH = "/api/timeline?view=chart";

export type TimelinePoint = {
  id: string;
  name: string;
  provider: string;
  releaseDate: string;
  score: number;
  coverage: number | null;
  indexOnly: boolean;
};

export const DAY_MS = 86_400_000;

// Release dates in UTC, as they are recorded: "Mar 14, 2023" and "Mar 2023".
export const DATE_FORMAT = new Intl.DateTimeFormat("en", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
});
export const MONTH_FORMAT = new Intl.DateTimeFormat("en", {
  timeZone: "UTC",
  month: "short",
  year: "numeric",
});

// A trailing release month in brackets: "GPT-4 Turbo (Jan 2024)" → "GPT-4 Turbo".
const RELEASE_MONTH = / \((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}\)$/;

/** The day GPT-4 was released, where the chart starts. */
export const TIMELINE_START_DATE = "2023-03-14";

/** Whether a point is GPT-4 as first released, the Timeline's landmark, named with or without its release month. */
export function isLandmark(point: Pick<TimelinePoint, "name" | "releaseDate">): boolean {
  return (
    point.name === "GPT-4 (Mar 2023)" ||
    (point.name === "GPT-4" && point.releaseDate === TIMELINE_START_DATE)
  );
}

/** A point's chart label: GPT-4, the Timeline's landmark, goes by its short name, and a compact plot drops a bracketed release month, which the star's place on the time axis already shows. */
export function timelinePointLabel(
  point: Pick<TimelinePoint, "name" | "releaseDate">,
  compact: boolean,
): string {
  const name = isLandmark(point) ? "GPT-4" : point.name;
  return compact ? name.replace(RELEASE_MONTH, "") : name;
}

/** The Timeline plot pads its scores out to 20-point gridlines, with a fixed range when no points are shown. */
export function timelineScoreDomain(scores: readonly number[]): [number, number] {
  if (scores.length === 0) return [60, 200];
  return [
    Math.floor((Math.min(...scores) - 5) / 20) * 20,
    Math.ceil((Math.max(...scores) + 8) / 20) * 20,
  ];
}

/** A point stands for its whole family, so it drops a configuration label as the leaderboard's public names do: `GPT-6 Sol (Fast)` → `GPT-6 Sol`. */
export function timelineModelName(model: HistoricalModel): string {
  const name = withoutConfigurationLabel(displayName(model));
  return modelName({ id: model.id, name, reasoning_effort: null });
}

/**
 * Follow reconciled family labels, keeping the source name for genuinely distinct preview releases.
 * The word "preview" and any parentheses it leaves empty are dropped before matching the family: `Gemini 2.5 Pro (Preview)` → `Gemini 2.5 Pro`.
 */
function displayName(model: HistoricalModel): string {
  const name = model.name
    .replace(/\bpreview\b/gi, "")
    .replace(/\(\s*\)/g, "")
    .trim();
  if (canonicalModelKey({ name }) === model.family) return name;
  const dated = model.releaseDate ? historicalReleaseName(name, model.releaseDate) : null;
  return dated && canonicalModelKey({ name: dated }) === model.family ? dated : model.name;
}
