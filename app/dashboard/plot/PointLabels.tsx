"use client";

/** Models' names beside their stars, drawn where `label-placement` puts them, and the measuring that placement needs. */

import { useCallback, useLayoutEffect, useRef, useState } from "react";

import { clamp } from "../../../src/model-atlas/math-utils";
import { type Margin, stableSvgNumber } from "./geometry";
import {
  labelRect,
  type PlacedLabel,
  type PointLabelPlacement,
  type PointLabelSize,
} from "./label-placement";

import styles from "./plot.module.css";

export function TextPointLabel({
  label,
  cx,
  cy,
  width,
  margin,
  height,
  xOffset = 10,
  placement,
  leaderMask,
}: {
  label: string;
  cx: number;
  cy: number;
  width: number;
  margin: Margin;
  height: number;
  xOffset?: number;
  placement?: PointLabelPlacement;
  /** Mask that hides this label's leader where it passes under other names. */
  leaderMask?: string;
}) {
  const labelOnLeft = cx > width - margin.right - 135;
  const y = clamp(cy - 8, margin.top + 12, height - margin.bottom - 6);
  const textX = placement?.x ?? (labelOnLeft ? cx - xOffset : cx + xOffset);
  const textY = placement?.y ?? y;
  const textAnchor = placement?.textAnchor ?? (labelOnLeft ? "end" : "start");
  return (
    <g>
      {placement?.line ? (
        <line
          className={styles.pointLabelLine}
          x1={stableSvgNumber(placement.line.x1)}
          y1={stableSvgNumber(placement.line.y1)}
          x2={stableSvgNumber(placement.line.x2)}
          y2={stableSvgNumber(placement.line.y2)}
          mask={leaderMask ? `url(#${leaderMask})` : undefined}
        />
      ) : null}
      <text
        className={styles.pointLabel}
        x={stableSvgNumber(textX)}
        y={stableSvgNumber(textY)}
        textAnchor={textAnchor}
      >
        {label}
      </text>
    </g>
  );
}

/** Both masks protect model names. Guides also leave room for the lines connecting names to stars. */
export function LabelMasks({
  guideId,
  leaderId,
  width,
  height,
  labels,
}: {
  guideId: string;
  leaderId: string;
  width: number;
  height: number;
  labels: readonly PlacedLabel[];
}) {
  const bounds = { x: 0, y: 0, width, height };
  return (
    <>
      <mask id={guideId} maskUnits="userSpaceOnUse" {...bounds}>
        <rect width={width} height={height} fill="white" />
        {labels.map(({ key, placement, size }) =>
          placement && size ? (
            <g key={key}>
              <rect {...labelRect(placement, size, 4)} fill="black" />
              {placement.line ? <line {...placement.line} stroke="black" strokeWidth={6} /> : null}
            </g>
          ) : null,
        )}
      </mask>
      <mask id={leaderId} maskUnits="userSpaceOnUse" {...bounds}>
        <rect width={width} height={height} fill="white" />
        {labels.map(({ key, placement, size }) =>
          placement && size ? (
            <rect key={key} {...labelRect(placement, size, 2)} fill="black" />
          ) : null,
        )}
      </mask>
    </>
  );
}

/**
 * Measure rendered label bounds after fonts and viewport changes so text and leaders share exact geometry.
 * A label's size depends only on its text and the layout's type size, so a changed set of labels measures only text not yet measured at this layout; fonts loading or the chart resizing measures every label again.
 */
export function useLabelSizes(textKey: string, compactLayout: boolean) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [labelSizes, setLabelSizes] = useState<Record<string, PointLabelSize>>({});
  const measuredTexts = useRef(new Set<string>());
  const measure = useCallback((all: boolean) => {
    if (!svgRef.current) return;
    const measured: Record<string, PointLabelSize> = {};
    for (const text of Array.from(
      svgRef.current.querySelectorAll<SVGTextElement>(`text.${styles.pointLabel}`),
    )) {
      const content = text.textContent ?? "";
      if (!all && measuredTexts.current.has(content)) continue;
      const box = text.getBBox();
      const baseline = text.y.baseVal.getItem(0).value;
      measured[content] = {
        width: box.width,
        ascent: baseline - box.y,
        descent: box.y + box.height - baseline,
      };
      measuredTexts.current.add(content);
    }
    if (Object.keys(measured).length === 0) return;
    setLabelSizes((previous) => {
      const changed = Object.entries(measured).some(([key, size]) => {
        const old = previous[key];
        return (
          !old ||
          Math.abs(old.width - size.width) > 0.1 ||
          Math.abs(old.ascent - size.ascent) > 0.1 ||
          Math.abs(old.descent - size.descent) > 0.1
        );
      });
      return changed ? { ...previous, ...measured } : previous;
    });
  }, []);
  useLayoutEffect(() => {
    let disposed = false;
    measuredTexts.current = new Set();
    void document.fonts.ready.then(() => {
      if (!disposed) measure(true);
    });
    return () => {
      disposed = true;
    };
  }, [compactLayout, measure]);
  useLayoutEffect(() => {
    measure(false);
    // An observer reports the chart's current size as soon as it starts watching, which was just measured.
    let observed = false;
    const observer = new ResizeObserver(() => {
      if (observed) measure(true);
      observed = true;
    });
    if (svgRef.current) observer.observe(svgRef.current);
    return () => observer.disconnect();
  }, [textKey, compactLayout, measure]);
  return { svgRef, labelSizes };
}
