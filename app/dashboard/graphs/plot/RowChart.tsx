"use client";

/** The kit the row charts share, where a row chart sets one model or lab per row, its name at the left, its value flush with the right edge, and its marks between on one axis: the row grid, the boxes a row's text and notes cover, row labels, trails, and domain tiles. */

import { useId } from "react";

import type { BenchmarkDomain } from "../../../../src/model-atlas/benchmarks/catalog";
import { domainIcons } from "../../../shared/DomainShares";
import { providerLogo } from "../../shared/provider-theme";
import { type Margin, monoWidth, type PlotBounds } from "./Primitives";
import { MUTED_STAR_GLOW } from "./sky-renderer";

import styles from "../graphs.module.css";

/** A row chart's margin: just enough above for the first row's note to clear the plot's edge, so the rows sit close under their head, room for each RowLabel on the left, the row's value set flush with the far right edge, and an axis beneath. */
function rowChartMargin(compact: boolean): Margin {
  return { top: 2, right: compact ? 60 : 76, bottom: 30, left: compact ? 140 : 204 };
}

const ROW_HEIGHT = 28;
// Where names and values beside the plot would leave it narrower than `leastPlot`, as on a phone, a row takes two lines: its name and value, then its marks across the full width. These are the two lines' centres within the row, its height, and the plot's side margins.
const TWO_LINE_ROW = { leastPlot: 240, text: 10, marks: 34, height: 46, side: 8 };

/** A row chart's rows at `width`: one line `ROW_HEIGHT` tall, or two lines where the plot beside the names would be too narrow; `markY` centres a row's marks and `textY` its name and value. */
export function rowChartRows(width: number, compact: boolean) {
  const oneLine = rowChartMargin(compact);
  const twoLine = width - oneLine.left - oneLine.right < TWO_LINE_ROW.leastPlot;
  const margin = twoLine
    ? { ...oneLine, left: TWO_LINE_ROW.side, right: TWO_LINE_ROW.side }
    : oneLine;
  const height = twoLine ? TWO_LINE_ROW.height : ROW_HEIGHT;
  const rowTop = (index: number) => margin.top + index * height;
  return {
    margin,
    rowHeight: height,
    rowTop,
    markY: (index: number) => rowTop(index) + (twoLine ? TWO_LINE_ROW.marks : height / 2),
    textY: (index: number) => rowTop(index) + (twoLine ? TWO_LINE_ROW.text : height / 2),
  };
}

// A row's name starts this far right of its logo's left edge.
const ROW_NAME_X = 22;
// A row name's 12.5px semibold sans runs about this wide per character.
const ROW_NAME_CHAR_WIDTH = 7.2;

/** The box a plot note covers, set at `x` as SVG anchors it with its baseline at `y`, for guides that pass behind it. */
export function noteBox(
  x: number,
  y: number,
  text: string,
  anchor: "start" | "middle" | "end",
): PlotBounds {
  const width = monoWidth(text, "micro");
  const left = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
  // The 10px type rises about 8px above its baseline and drops 3px below it.
  return { left, right: left + width, top: y - 8, bottom: y + 3 };
}

/** The box a row's value set in caption type from `x` and centred on `y` covers, for guides that pass behind it and pointers that pick by it. */
export function valueBox(x: number, y: number, value: string): PlotBounds {
  return { left: x, right: x + monoWidth(value, "caption"), top: y - 7, bottom: y + 7 };
}

/** The box a row's `RowLabel` centred on `y` covers. */
export function rowNameBox(y: number, name: string): PlotBounds {
  return {
    left: 0,
    right: ROW_NAME_X + name.length * ROW_NAME_CHAR_WIDTH,
    top: y - 8,
    bottom: y + 8,
  };
}

/** The boxes a row's `RowLabel` centred on `y` and its value set flush with the right edge at `width` cover, for guides that pass behind them and pointers that pick by them. */
export function rowTextBoxes(y: number, name: string, value: string, width: number): PlotBounds[] {
  return [rowNameBox(y, name), valueBox(width - monoWidth(value, "caption"), y, value)];
}

/** `name` cut to `characters`, its last kept character an ellipsis where it runs longer. */
export function clippedName(name: string, characters: number): string {
  return name.length > characters ? `${name.slice(0, characters - 1)}…` : name;
}

// A quiet row, one the pointer or a find query leaves out, keeps this much of its light: its marks and the notes among them fade further than its name and value, which stay readable.
export const QUIET = { mark: 0.35, text: 0.4 } as const;

// Every row chart's line brightens to its lab's full colour at its star through its `stops`, each an offset along the line from its start and an opacity. A bar runs from the axis, so it emerges from nothing there, as the hero register's score tracks and the table's score cells do, yet is mostly lit within its first fifth, so a long bar reads along its whole length; it is thick enough to read as a bar. A span joins two models, so it starts at a third of the colour to keep its first star on the line, and stays the hairline the stars along it lie on.
export const TRAIL: Record<
  "bar" | "span",
  { thickness: number; stops: readonly (readonly [offset: number, opacity: number])[] }
> = {
  bar: {
    thickness: 2.5,
    stops: [
      [0, 0],
      [0.2, 0.65],
      [1, 1],
    ],
  },
  span: {
    thickness: 1,
    stops: [
      [0, MUTED_STAR_GLOW],
      [1, 1],
    ],
  },
};

/** The dashboard's trail, the line every row chart draws: along `y` from `from` to `to`, either way round, brightening into `color` at its star at `to`. A plot draws it beneath its stars, so their light lies over it. */
export function Trail({
  from,
  to,
  y,
  color,
  kind,
}: {
  from: number;
  to: number;
  y: number;
  color: string;
  kind: keyof typeof TRAIL;
}) {
  const id = useId();
  const { thickness, stops } = TRAIL[kind];
  return (
    <>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={from} x2={to} y1={y} y2={y}>
        {stops.map(([offset, opacity]) => (
          <stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />
        ))}
      </linearGradient>
      <rect
        x={Math.min(from, to)}
        y={y - thickness / 2}
        width={Math.abs(to - from)}
        height={thickness}
        rx={thickness / 2}
        fill={`url(#${id})`}
      />
    </>
  );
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
  const logo = providerLogo(provider);
  return (
    <g opacity={dimmed ? QUIET.text : 1}>
      {logo ? <image href={logo} x={0} y={y - 7} width={14} height={14} /> : null}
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
