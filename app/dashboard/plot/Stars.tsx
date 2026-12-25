"use client";

/** A model's star as SVG draws it: in place of the WebGL sky where that cannot draw, and the soft glows beneath emphasised marks. */

import { type CSSProperties, useId } from "react";

import { type PlotBounds, stableSvgNumber } from "./geometry";
import type { SkyPlotStar } from "./sky-renderer";

import styles from "./plot.module.css";

// A star is a lit centre inside a ring of its provider colour, as fractions of its radius: the ring's centre line and its width.
const STAR_RING_CENTRE = 0.72;
const STAR_RING_WIDTH = 0.56;

export function starCore(radius: number, color: string) {
  return {
    r: stableSvgNumber(radius * STAR_RING_CENTRE),
    strokeWidth: stableSvgNumber(radius * STAR_RING_WIDTH),
    style: { "--star": color } as CSSProperties,
  };
}

type StarLight = {
  key: string;
  cx: number;
  cy: number;
  /** Radius of the star; its glow spreads just past it. */
  radius: number;
  color: string;
  /** Frontier models glow faintly; the selected model a little more. */
  emphasis: "frontier" | "selected";
  /** Dimming shared with the star, from 0 to 1. */
  opacity?: number;
};

// Glow size in star radii and its strength before the blur softens it; kept tight so marks stay legible.
const STAR_GLOW = {
  frontier: { reach: 1.3, strength: 0.24 },
  selected: { reach: 1.6, strength: 0.4 },
} as const;
const STAR_GLOW_BLUR = 1.6;

/** Light emphasised stars from one softly blurred layer beneath the marks, at the cost of a single filter per chart. */
export function StarGlows({ stars, bounds }: { stars: readonly StarLight[]; bounds: PlotBounds }) {
  const id = useId();
  const margin = STAR_GLOW_BLUR * 8;
  return (
    <g className={styles.starGlows} aria-hidden="true">
      <defs>
        <filter
          id={id}
          filterUnits="userSpaceOnUse"
          x={bounds.left - margin}
          y={bounds.top - margin}
          width={bounds.right - bounds.left + margin * 2}
          height={bounds.bottom - bounds.top + margin * 2}
        >
          <feGaussianBlur stdDeviation={STAR_GLOW_BLUR} />
        </filter>
      </defs>
      <g filter={`url(#${id})`}>
        {stars.map(({ key, cx, cy, radius, color, emphasis, opacity = 1 }) => (
          <circle
            key={key}
            cx={stableSvgNumber(cx)}
            cy={stableSvgNumber(cy)}
            r={stableSvgNumber(radius * STAR_GLOW[emphasis].reach)}
            fill={color}
            opacity={opacity * STAR_GLOW[emphasis].strength}
          />
        ))}
      </g>
    </g>
  );
}

/** The SVG's own star for a model, painted only where the sky cannot draw it. */
export function StarMark({
  cx,
  cy,
  color,
  radius = 3,
}: {
  cx: number;
  cy: number;
  color: string;
  radius?: number;
}) {
  return (
    <circle
      className={styles.starCore}
      cx={cx}
      cy={cy}
      {...starCore(radius, color)}
      pointerEvents="none"
    />
  );
}

/** WebGL scales the whole sprite. The SVG fallback measures only the disc in pixels. */
export type FigureStar = SkyPlotStar & { radius: number };

export function StarMarks({ stars }: { stars: readonly FigureStar[] }) {
  return stars.map(({ key, x, y, color, radius, glow }) => (
    <g key={key} className={styles.dims} opacity={glow}>
      <StarMark cx={x} cy={y} color={color} radius={radius} />
    </g>
  ));
}
