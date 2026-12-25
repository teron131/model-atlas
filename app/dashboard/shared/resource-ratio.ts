/** Resource ratios share one multiplier notation and one median-relative bar geometry across leaderboard cells, the model sheet, axes, and hover details; only an axis tick, an exact step, prints without padding zeros. */

import type { CSSProperties } from "react";

import type { ResourceRatioSummary } from "../../../src/model-atlas/stats/resource-ratios";

// Bars reach the track's ends at 16× or 1/16× (four doublings); every column shares this fixed scale, however wide its spread.
const RATIO_TRACK_DOUBLINGS = 4;
// A power below one on the doubling count widens small factors and keeps large ones apart: 0.74× still reads as a saving, 1.05× stays a stub, and 6.2× and 11× draw visibly apart.
const RATIO_CURVE = 0.6;

/** Two significant figures match the precision of benchmark-median ratios while keeping small positive ratios legible; missing evidence stays distinct from zero consumption. */
export function formatResourceRatio(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "-";
  if (value === 0) return "0×";
  return `${value >= 10 ? value.toFixed(0) : value.toPrecision(2)}×`;
}

/** The hover note of an amount drawn on its column's median bar: the exact ratio, which the bar's fixed scale only approximates. */
export function columnMedianNote(ratio: number | null | undefined): string | undefined {
  return ratio == null ? undefined : `${formatResourceRatio(ratio)} the column median`;
}

/** The hover note of a resource ratio: how much measured evidence its median rests on. */
export function ratioCoverageNote({ benchmarkCount, sourceCount }: ResourceRatioSummary): string {
  return `${benchmarkCount} measured benchmarks · ${sourceCount} source measurements`;
}

/** An axis tick sits on an exact step, so it drops the zeros that two significant figures pad a measured ratio with: 0.5 → "0.5×", 1 → "1×", 20 → "20×". */
export function formatRatioTick(value: number): string {
  return `${Number(value.toPrecision(2))}×`;
}

/** Zero or missing amounts have no place on a ratio's log track, so only a positive finite ratio draws a bar. */
export function isDrawableRatio(ratio: number | null | undefined): ratio is number {
  return ratio != null && Number.isFinite(ratio) && ratio > 0;
}

/** Place a positive ratio's bar on the fixed doubling track, growing from the 1× median tick, as the `.ratio-track` CSS variables. */
export function ratioTrackStyle(ratio: number): CSSProperties {
  const doublings = Math.log2(ratio);
  const extent = Math.min(1, (Math.abs(doublings) / RATIO_TRACK_DOUBLINGS) ** RATIO_CURVE);
  const position = 0.5 + (Math.sign(doublings) * extent) / 2;
  // Fixed precision keeps server and browser logarithms serializing the same style.
  return {
    "--ratio-bar-start": `${(Math.min(position, 0.5) * 100).toFixed(2)}%`,
    "--ratio-bar-width": `${(Math.abs(position - 0.5) * 100).toFixed(2)}%`,
  } as CSSProperties;
}
