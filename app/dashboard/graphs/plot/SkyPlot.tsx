"use client";

/**
 * A chart's plot with its stars drawn in the hero's light under the chart's SVG.
 * The stage stacks the section's horizon, an SVG underlay, the WebGL stars, and the SVG at one set of coordinates; the light theme and browsers without WebGL keep the SVG's own drawing.
 * When the plot changes its view the stage also moves its stars' names, which stay SVG text over the canvas.
 * `SkyStar` carries the same star to HTML marks that stand for a model outside the plots.
 */

import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from "react";

import { prefersReducedMotion } from "../../../shared/use-media-query";
import { fadeIn } from "../../shared/motion";
import { changesView, TRAVEL_TIMING } from "../../shared/sky-light";
import type { ScreenPoint } from "./Primitives";
import {
  createSkyRenderer,
  type SkyPlotScene,
  type SkyStarRole,
  stillStarImage,
  stillStarSpan,
} from "./sky-renderer";
import { useSkyCanvas } from "./use-sky-canvas";

import styles from "../graphs.module.css";

// Twinkle is slow, so ambient frames run at this interval.
const AMBIENT_FRAME_MS = 1000 / 30;

export function SkyPlot({
  scene,
  horizon,
  underlay,
  children,
}: {
  scene: SkyPlotScene;
  /** The `Horizon` behind the plot, at the scene's coordinates. */
  horizon?: ReactNode;
  /** SVG marks at the scene's coordinates drawn beneath the stars, whose light lies over them. */
  underlay?: ReactNode;
  children?: ReactNode;
}) {
  const { canvasRef, live } = useSkyCanvas({
    create: createSkyRenderer,
    scene,
    mark: "data-sky",
    ambientMs: AMBIENT_FRAME_MS,
  });
  const stageRef = useStarFlight(scene, live);
  return (
    <div className={styles.skyStage} ref={stageRef}>
      {horizon}
      {underlay == null ? null : (
        <svg
          className={styles.skyUnderlay}
          viewBox={`0 0 ${scene.width} ${scene.height}`}
          aria-hidden="true"
        >
          {underlay}
        </svg>
      )}
      <canvas ref={canvasRef} className={styles.skyCanvas} data-light aria-hidden="true" />
      {children}
    </div>
  );
}

/** A name's anchor in the plot, in CSS pixels. */
type NamePlace = { x: number; y: number; anchor: string | null };
type Flight = { mark: SVGElement; from: ScreenPoint; to: ScreenPoint };

// A name that was not lit before comes up over this last share of the flight, by when the names on their way have cleared its place.
const NAME_ARRIVAL = 0.4;

/**
 * Carries each lit name along with its star when the plot changes its view, so a reader can follow a model to its new place, and the SVG's own stars where the sky does not draw them.
 * The plot tags a star's name with `data-star-name` and its SVG mark with `data-star`, both the star's key.
 */
function useStarFlight(scene: SkyPlotScene, live: boolean) {
  const stageRef = useRef<HTMLDivElement>(null);
  const shown = useRef<{ scene: SkyPlotScene; names: Map<string, NamePlace> } | null>(null);
  useLayoutEffect(() => {
    let latest = true;
    // New names are measured and placed in further renders before the next paint, and a microtask runs after the last of them.
    queueMicrotask(() => {
      const stage = stageRef.current;
      if (!latest || stage == null) return;
      const from = shown.current;
      const marks = Array.from(
        stage.querySelectorAll<SVGElement>("[data-star-name]:not([aria-hidden])"),
      );
      const names = new Map(marks.map((mark) => [mark.dataset.starName!, namePlace(mark)]));
      shown.current = { scene, names };
      if (from == null || !changesView(from.scene, scene) || prefersReducedMotion()) return;
      const left = new Map(from.scene.stars.map((star) => [star.key, star]));
      const reached = new Map(scene.stars.map((star) => [star.key, star]));
      const starFlight = (mark: SVGElement, key: string): Flight[] => {
        const origin = left.get(key);
        const star = reached.get(key);
        return origin == null || star == null ? [] : [{ mark, from: origin, to: star }];
      };
      const joining: SVGElement[] = [];
      const flights = marks.flatMap((mark) => {
        const key = mark.dataset.starName!;
        const name = names.get(key)!;
        const before = from.names.get(key);
        if (before?.anchor === name.anchor) return [{ mark, from: before, to: name }];
        // A name that changes sides of its star would jump by its own length, so it leaves from the star like a new one.
        joining.push(mark);
        return starFlight(mark, key);
      });
      if (!live) {
        for (const mark of Array.from(stage.querySelectorAll<SVGElement>("[data-star]")))
          flights.push(...starFlight(mark, mark.dataset.star!));
      }
      fly(flights);
      for (const mark of joining)
        fadeIn(mark, {
          delay: TRAVEL_TIMING.duration * (1 - NAME_ARRIVAL),
          duration: TRAVEL_TIMING.duration * NAME_ARRIVAL,
          fill: "backwards",
        });
    });
    return () => {
      latest = false;
    };
  });
  return stageRef;
}

function namePlace(mark: SVGElement): NamePlace {
  const text = mark.querySelector("text")!;
  return {
    x: Number(text.getAttribute("x")),
    y: Number(text.getAttribute("y")),
    anchor: text.getAttribute("text-anchor"),
  };
}

/** Moves each mark, which stands at `to`, there from `from`, or from wherever a flight still under way has it. */
function fly(flights: readonly Flight[]) {
  // Every mark is read before the first one moves, since a read after a move restyles the plot.
  const offsets = flights.map(({ mark }) =>
    getComputedStyle(mark)
      .translate.split(" ")
      .map((at) => parseFloat(at) || 0),
  );
  flights.forEach(({ mark, from, to }, index) => {
    const [x = 0, y = 0] = offsets[index]!;
    mark.animate(
      { translate: [`${from.x - to.x + x}px ${from.y - to.y + y}px`, "0px 0px"] },
      TRAVEL_TIMING,
    );
  });
}

/**
 * A model's star outside the plots, as the hero register draws one: the plots' own star for `role` as a still image, centred where `className` places it.
 * It stays empty until the client has drawn the image, and where WebGL cannot run.
 */
export function SkyStar({
  color,
  role,
  className,
  style,
}: {
  color: string;
  role: SkyStarRole;
  /** Places the star; a CSS module's class may be missing from its typed map. */
  className: string | undefined;
  style?: CSSProperties;
}) {
  const [image, setImage] = useState<string | null>(null);
  useLayoutEffect(() => setImage(stillStarImage(color, role)), [color, role]);
  const span = stillStarSpan(role);
  return (
    <span
      aria-hidden="true"
      className={className == null ? styles.skyStar : `${styles.skyStar} ${className}`}
      style={
        {
          ...style,
          width: span,
          height: span,
          "--sky-star": image == null ? "none" : `url(${image})`,
        } as CSSProperties
      }
    />
  );
}
