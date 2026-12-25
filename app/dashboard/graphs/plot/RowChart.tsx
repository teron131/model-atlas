"use client";

/** The kit the row charts share, where a row chart sets one model or lab per row, its name at the left, its value flush with the right edge, and its marks between on one axis: row labels and their hit areas, trails, and domain tiles. */

import { useId } from "react";

import type { BenchmarkDomain } from "../../../../src/model-atlas/benchmarks/catalog";
import { domainIcons } from "../../../shared/DomainShares";
import { providerLogo } from "../../shared/provider-theme";
import type { PlotBounds } from "./Primitives";

import styles from "../graphs.module.css";

// A row's name starts this far right of its logo's left edge.
const ROW_NAME_X = 22;
// A row name's 12.5px semibold sans runs about this wide per character.
const ROW_NAME_CHAR_WIDTH = 7.2;

/** The box a row's `RowLabel` centred on `y` covers. */
export function rowNameBox(y: number, name: string): PlotBounds {
  return {
    left: 0,
    right: ROW_NAME_X + name.length * ROW_NAME_CHAR_WIDTH,
    top: y - 8,
    bottom: y + 8,
  };
}

/** `name` cut to `characters`, its last kept character an ellipsis where it runs longer. */
export function clippedName(name: string, characters: number): string {
  return name.length > characters ? `${name.slice(0, characters - 1)}…` : name;
}

// Break at the space or hyphen that keeps the longer line shortest, preferring a space so a version stays whole. `GPT-6.2 Sol` → `GPT-6.2`, `Sol`.
export function balancedNameLines(name: string, characters: number): [string, string | null] {
  if (name.length <= characters) return [name, null];
  let best: [string, string | null] = [name, null];
  let widest = Infinity;
  for (const { index, 0: mark } of name.matchAll(/[ -]/g)) {
    const first = name.slice(0, mark === " " ? index : index + 1);
    const second = name.slice(index + 1);
    const longest = Math.max(first.length, second.length) + (mark === "-" ? 0.5 : 0);
    if (second.length > 0 && longest < widest) {
      widest = longest;
      best = [first, second];
    }
  }
  return best;
}

// A quiet row, one the pointer or a find query leaves out, keeps this much of its light: its marks and the notes among them fade further than its name and value, which stay readable.
export const QUIET = { mark: 0.35, text: 0.4 } as const;

/** Rows over a horizon at their foot end this far above it, clear of its brightest light. */
export const ROWS_ABOVE_HORIZON = 84;

// Bar stars need a wider core than isolated points to stand clear of their trails.
export const BAR_STAR_SCALE = 1.25;

/** The halo falls off across the bar and towards the axis, leaving the solid line unfiltered. */
function BarGradient({ id, color }: { id: string; color: string }) {
  return (
    <>
      <linearGradient id={id}>
        <stop offset="0" stopColor={color} stopOpacity={0} />
        <stop offset="0.25" stopColor={color} stopOpacity={0.55} />
        <stop offset="0.9" stopColor={color} stopOpacity={0.9} />
        <stop offset="1" stopColor={`color-mix(in srgb, ${color} 60%, var(--ink))`} />
      </linearGradient>
      <radialGradient id={`${id}-halo`} cx="1" cy="1" r="0.85" gradientTransform="scale(1 0.5)">
        <stop stopColor={color} stopOpacity={0.28} />
        <stop offset="0.38" stopColor={color} stopOpacity={0.18} />
        <stop offset="0.65" stopColor={color} stopOpacity={0.06} />
        <stop offset="1" stopColor={color} stopOpacity={0} />
      </radialGradient>
    </>
  );
}

/** Fading a wider strip in over the tail keeps long, shallow tapers from rendering as steps. Leftward leads mirror both strips. */
function StarBar({
  from,
  to,
  y,
  thickness,
  gradient,
}: {
  from: number;
  to: number;
  y: number;
  thickness: number;
  gradient: string;
}) {
  const width = Math.abs(to - from);
  return (
    <g transform={`translate(${from} ${y}) scale(${to < from ? -1 : 1} 1)`}>
      <rect
        className={styles.barHalo}
        y={-5.5}
        width={width}
        height={11}
        fill={`url(#${gradient}-halo)`}
      />
      <g fill={`url(#${gradient})`} shapeRendering="crispEdges">
        <rect y={(1 - thickness) / 2} width={width} height={thickness - 1} />
        <rect x={width / 4} y={-thickness / 2} width={width * 0.75} height={thickness} />
      </g>
    </g>
  );
}

type BarLine = { from: number; to: number; y: number; color: string };

/** A bar brightens from the axis to its star, where it reaches its full `thickness` in pixels. */
export function Trail({ from, to, y, color, thickness = 3 }: BarLine & { thickness?: number }) {
  const id = useId();
  return (
    <>
      <BarGradient id={id} color={color} />
      <StarBar from={from} to={to} y={y} thickness={thickness} gradient={id} />
    </>
  );
}

/** A row's bar out to its star on a lit edge: the table's own 2px, since a thicker one outweighs its star beside that light. */
export function EdgeBar({ dimmed, ...bar }: BarLine & { dimmed: boolean }) {
  return (
    <g className={styles.dims} opacity={dimmed ? QUIET.mark : 1}>
      <Trail {...bar} thickness={2} />
    </g>
  );
}

export function PlotLogo({
  href,
  x,
  y,
  size = 14,
}: {
  href: string | null;
  x: number;
  y: number;
  size?: number;
}) {
  return href ? <image href={href} x={x} y={y} width={size} height={size} /> : null;
}

/** A plot row's model: its lab's logo, then its name, vertically centred on `y`. */
export function RowLabel({
  y,
  name,
  provider,
  dimmed = false,
}: {
  y: number;
  name: string;
  provider: string | null;
  dimmed?: boolean;
}) {
  return (
    <g className={styles.dims} opacity={dimmed ? QUIET.text : 1}>
      <PlotLogo href={providerLogo(provider)} x={0} y={y - 7} />
      <text className={styles.rowName} x={ROW_NAME_X} y={y} dy="0.34em">
        {name}
      </text>
    </g>
  );
}

// A domain's chip in a plot matches the weights map's legend: a 14px tile in the label's colour carrying its icon 2px in.
export const DOMAIN_TILE = { size: 14, inset: 2 };

/** A domain's icon on its label-coloured tile, its top left corner at `x`, `y`; a tile smaller than the legend's, for rows set closer, keeps the icon's inset. */
export function DomainTile({
  domain,
  x,
  y,
  size = DOMAIN_TILE.size,
}: {
  domain: BenchmarkDomain;
  x: number;
  y: number;
  size?: number;
}) {
  const Icon = domainIcons[domain];
  return (
    <>
      <rect
        x={x}
        y={y}
        width={size}
        height={size}
        rx={2}
        style={{ fill: `var(--domain-tone-${domain})` }}
      />
      <Icon
        className={styles.domainIcon}
        x={x + DOMAIN_TILE.inset}
        y={y + DOMAIN_TILE.inset}
        size={size - DOMAIN_TILE.inset * 2}
        strokeWidth={2}
        aria-hidden
      />
    </>
  );
}
