"use client";

/**
 * A plot on the dashboard's sky: `stars` are drawn by the sky where it runs, lines in `underlay` lie beneath them, and the SVG in `children` carries everything else at the same coordinates over them.
 * A plot drawn wider than its host scrolls sideways inside it, as the leaderboard's table does, instead of squeezing; a mouse, which has no sideways scroll, pans it by dragging any mark tagged `data-pans`.
 */

import {
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
} from "react";

import { useDragPan } from "../../shared/use-drag-pan";
import type { useChartLayout } from "../use-chart-layout";
import { Horizon } from "./Horizon";
import { pickAt, pickHandlers, type PickName, type PickStar } from "./Interaction";
import { horizonAcross, type PlotBounds, StarMark } from "./Primitives";
import type { SkyPlotScene, SkyPlotStar } from "./sky-renderer";
import { SkyPlot } from "./SkyPlot";

import styles from "../graphs.module.css";

/** WebGL scales the whole sprite. The SVG fallback measures only the disc in pixels. */
export type FigureStar = SkyPlotStar & { radius: number };

export function StarMarks({ stars }: { stars: readonly FigureStar[] }) {
  return stars.map(({ key, x, y, color, radius, glow }) => (
    <g key={key} className={styles.dims} opacity={glow}>
      <StarMark cx={x} cy={y} color={color} radius={radius} />
    </g>
  ));
}

export function SkyFigure({
  layout,
  width = layout.width,
  pinned,
  overview,
  textEdges,
  height,
  bounds,
  stars,
  flare,
  found = [],
  altitude = false,
  horizon,
  clearing,
  label,
  underlay,
  role = "img",
  reveal,
  pick,
  onLeave,
  children,
}: {
  layout: ReturnType<typeof useChartLayout>;
  /** The width the plot is drawn at, when a chart needs more than its host gives. */
  width?: number;
  /** Marks in the plot's coordinates that hold the left edge while the plot scrolls and fades out before them, in a strip `width` wide; they are drawn here and not in `children`. */
  pinned?: { width: number; marks: ReactNode };
  /** A fixed overview can pan a wide plot through its native scroller. */
  overview?: (scroller: RefObject<HTMLDivElement | null>) => ReactNode;
  /** Set where names stand at both of the plot's edges, as a row chart's do: on a phone the plot then keeps the panel's text inset, so they line up under its head, where other plots take the page gutters; a pinned strip keeps the left inset on its own. */
  textEdges?: "both";
  height: number;
  bounds: PlotBounds;
  /** Lets stars grow and brighten with height; a table's rows leave it off, so theirs keep one size and light. */
  altitude?: boolean;
  /** The section's horizon behind the figure: `foot` lays it level under the plot from one side of the window to the other, and a chart that draws its own passes that `Horizon`, at the coordinates of the host. */
  horizon?: "foot" | ReactElement;
  /** Where the chart's dots stand free in the sky over a `foot` horizon, whose faint stars leave it clear; a chart that draws its own horizon passes it there. */
  clearing?: PlotBounds;
  stars: readonly SkyPlotStar[];
  /** Key of the star under the pointer, which flares. */
  flare: string | null;
  /** Stars of the models the find field located, which flare out once from when they were located. */
  found?: SkyPlotScene["found"];
  label: string;
  /** Lines beneath the stars, whose light lies over them, as `SkyPlot` draws them. */
  underlay?: ReactNode;
  /** `group` when the figure's marks are buttons, so assistive technology reaches them, as it does the Timeline's stars. */
  role?: "img" | "group";
  /** An x in the plot's coordinates that a plot wider than its host scrolls into view, centred, whenever it changes and lies outside the view; a reader's own scroll stands until then. */
  reveal?: number;
  /** The marks the pointer picks among, as Pareto picks: `onPoint` follows a mouse, and `onPick` takes a click or tap, `null` in empty sky. */
  pick?: {
    stars: readonly PickStar[];
    names: readonly PickName[];
    onPoint: (key: string | null) => void;
    onPick: (key: string | null) => void;
  };
  onLeave: () => void;
  children: ReactNode;
}) {
  const { plotHost, compact } = layout;
  const scrolls = width > layout.width;
  const scrollerRef = useRef<HTMLDivElement>(null);
  const pan = useDragPan({
    accepts: (target) => scrolls && target.closest("[data-pans]") != null,
    scrollLeft: () => scrollerRef.current!.scrollLeft,
    scrollTo: (left) => {
      scrollerRef.current!.scrollLeft = left;
    },
  });
  const pinnedWidth = pinned?.width ?? 0;
  useLayoutEffect(() => {
    if (reveal == null || !scrolls) return;
    const scroller = scrollerRef.current!;
    const { scrollLeft, clientWidth } = scroller;
    // The pinned strip covers the view's left edge, so a point under it is out of view too.
    if (reveal >= scrollLeft + pinnedWidth && reveal <= scrollLeft + clientWidth) return;
    scroller.scrollLeft = reveal - (pinnedWidth + clientWidth) / 2;
  }, [reveal, scrolls, pinnedWidth]);
  const foot = horizonAcross([{ x: layout.width / 2, y: bounds.bottom }], bounds, null);
  const scene: SkyPlotScene = {
    width,
    height,
    bounds,
    altitude,
    stars,
    view: null,
    flare,
    found,
    compact,
  };
  return (
    <div
      {...plotHost}
      className={styles.chartWrap}
      data-text-edges={textEdges ?? (pinned == null ? undefined : "left")}
    >
      {scrolls && overview?.(scrollerRef)}
      <div
        className={styles.figureStage}
        style={{ "--pinned-width": `${pinnedWidth}px` } as CSSProperties}
      >
        {/* A plot wider than its host scrolls over a horizon that stays put. */}
        {horizon === "foot" ? (
          <Horizon
            across="window"
            rim={foot}
            leader={null}
            width={layout.width}
            bounds={bounds}
            clearing={clearing}
          />
        ) : (
          horizon
        )}
        <div
          className={styles.scroller}
          data-scrolls={scrolls || undefined}
          ref={scrollerRef}
          {...pan}
        >
          <div className={styles.scrollStage} style={{ width }}>
            <SkyPlot scene={scene} underlay={underlay}>
              <svg
                viewBox={`0 0 ${width} ${height}`}
                role={role}
                aria-label={label}
                {...(pick == null
                  ? {}
                  : pickHandlers({
                      hitAt: (at) => pickAt(at, bounds, pick.stars, pick.names),
                      onPoint: pick.onPoint,
                      onPick: pick.onPick,
                    }))}
                onPointerLeave={onLeave}
              >
                {children}
              </svg>
            </SkyPlot>
          </div>
        </div>
        {pinned == null ? null : (
          <svg
            className={styles.pinned}
            viewBox={`0 0 ${pinned.width} ${height}`}
            style={{ width: pinned.width, height, margin: 0 }}
            aria-hidden="true"
          >
            {pinned.marks}
          </svg>
        )}
      </div>
    </div>
  );
}
