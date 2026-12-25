/** Pareto's amounts at the lengths its axis ticks and readouts have room for, which round further than the leaderboard's own formats. */

const tooltipIntegerFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const tooltipDecimalFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
});

/** A value at or below 1 is read as a fraction and scaled to a percentage. */
export function toPercent(value: number): number {
  return value <= 1 ? value * 100 : value;
}

export function formatPercentScore(value: number): string {
  // Benchmark sources report score percentages at roughly tenth-point precision.
  const roundedToTenth = Number(value.toFixed(1));
  if (value < 100 && roundedToTenth >= 100) {
    return "99.9%";
  }
  const roundedToWhole = Math.round(roundedToTenth);
  return Math.abs(roundedToTenth - roundedToWhole) < 0.001
    ? `${roundedToWhole}%`
    : `${roundedToTenth.toFixed(1)}%`;
}

export function formatMoney(value: number): string {
  if (value < 1) {
    return `$${value.toFixed(2)}`;
  }
  if (value < 10) {
    return `$${value.toFixed(1)}`;
  }
  return `$${value.toFixed(0)}`;
}

export function formatCompact(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `${Number((value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1))}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${Number((value / 1_000).toFixed(value >= 10_000 ? 0 : 1))}K`;
  }
  if (Number.isInteger(value)) {
    return String(value);
  }
  return value.toFixed(value >= 10 ? 0 : 1);
}

export function formatTooltipNumber(value: number): string {
  return Number.isInteger(value)
    ? tooltipIntegerFormatter.format(value)
    : tooltipDecimalFormatter.format(value);
}

function formatSeconds(value: number) {
  if (Number.isInteger(value)) {
    return `${value.toFixed(0)}s`;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)}s`;
}

export function formatDurationShort(seconds: number): string {
  if (seconds >= 172_800) {
    return `${Number((seconds / 86_400).toFixed(seconds >= 864_000 ? 0 : 1))}d`;
  }
  if (seconds >= 7_200) {
    return `${Number((seconds / 3_600).toFixed(seconds >= 36_000 ? 0 : 1))}h`;
  }
  return formatSeconds(seconds);
}
