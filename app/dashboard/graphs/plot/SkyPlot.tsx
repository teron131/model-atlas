"use client";

/**
 * A chart's plot with its stars drawn in the hero's light under the chart's SVG.
 * The stage stacks the section's horizon, an SVG underlay, the WebGL stars, and the SVG at one set of coordinates; the light theme and browsers without WebGL keep the SVG's own drawing.
 * `SkyStar` carries the same star to HTML marks that stand for a model outside the plots.
 */

import { type CSSProperties, type ReactNode, useLayoutEffect, useState } from "react";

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
  children: ReactNode;
}) {
  const { canvasRef } = useSkyCanvas({
    create: createSkyRenderer,
    scene,
    mark: "data-sky",
    ambientMs: AMBIENT_FRAME_MS,
  });
  return (
    <div className={styles.skyStage}>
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
