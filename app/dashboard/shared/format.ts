/** How the dashboard prints scores, amounts, ranks and refresh dates wherever they stand, and reads a printed value back as its number. A formatter that takes `null` prints "-" for a missing or non-finite value. */

import { clamp01 } from "../../../src/model-atlas/math-utils";

// Refresh times are UTC epoch seconds; formatting in UTC keeps server and client renders identical.
const refreshDates = {
  long: new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }),
  short: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
  /** For a date within the last month, whose year goes without saying. */
  recent: new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  }),
  timed: new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  }),
};

/** A rank in words, "st", "nd", or "rd" after a last digit of 1, 2, or 3 outside the teens, otherwise "th": 1 → "1st", 12 → "12th", 23 → "23rd". */
export function formatOrdinal(rank: number): string {
  const teen = rank % 100 >= 11 && rank % 100 <= 13;
  return `${rank}${teen ? "th" : (["th", "st", "nd", "rd"][rank % 10] ?? "th")}`;
}

export const formatRefreshDate = (
  epochSeconds: number,
  length: keyof typeof refreshDates = "long",
) => refreshDates[length].format(epochSeconds * 1000);

export const formatScore = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? value.toFixed(1) : "-";

export const formatEvidenceSupport = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value)
    ? `${Math.round(clamp01(value) * 100)}%`
    : "-";

/** Three significant figures, with whole cents kept below $100 and no zeros past them: `0.07125` → `$0.0713`, `0.1` → `$0.10`, `41.0781` → `$41.08`, `152.37` → `$152`. */
export const formatCost = (value: number | null | undefined) => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "-";
  }
  const magnitude = Math.abs(value);
  const decimals = magnitude >= 100 ? 0 : Math.max(2, 2 - Math.floor(Math.log10(magnitude || 1)));
  const amount = magnitude.toLocaleString("en-US", {
    minimumFractionDigits: Math.min(2, decimals),
    maximumFractionDigits: decimals,
  });
  return `${value < 0 ? "-" : ""}$${amount}`;
};

export const formatCompactNumber = (value: number | null | undefined) => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "-";
  }
  if (Math.abs(value) >= 1_000_000_000) {
    return `${Number((value / 1_000_000_000).toFixed(1))}B`;
  }
  if (Math.abs(value) >= 1_000_000) {
    return `${Number((value / 1_000_000).toFixed(1))}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${Number((value / 1_000).toFixed(1))}K`;
  }
  return value.toFixed(value < 100 ? 1 : 0);
};

/** A printed value read back as its number, so a gap between two printed values matches what their cells show: `"72.4%"` → `72.4`, `"-$1,234.5"` → `-1234.5`. */
export function displayedNumber(text: string): number {
  return Number(text.replace(/[^\d.-]/g, ""));
}

/** How far apart two printed values stand, so a lead matches what their cells show whatever scale the source reports. */
export function displayedGap(text: string, other: string): number {
  return Math.abs(displayedNumber(text) - displayedNumber(other));
}

export const formatContext = (value: number | null | undefined) => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "-";
  }
  if (value >= 1_000_000) {
    return `${Number((value / 1_000_000).toFixed(1))}M`;
  }
  return `${Math.round(value / 1000)}K`;
};

export function signedDelta(value: number): string {
  return `${value > 0 ? "+" : value < 0 ? "−" : "±"}${Math.abs(value).toFixed(1)}`;
}
