"use client";

/** Methodology figures: phones shrink each to the column's width, where its labels are too small to read, so a tap opens it full-screen. */

import { Maximize2 } from "lucide-react";
import Image from "next/image";
import { type ReactNode, useState } from "react";
import { createPortal } from "react-dom";

import { useMediaQuery } from "../shared/use-media-query";
import { ScreenDialog } from "./ScreenDialog";

import styles from "./methodology.module.css";

// Matches the stylesheet breakpoint where figures shrink to the column's width.
const SHRUNK_FIGURE_QUERY = "(max-width: 719px)";
// An opened figure's 15px labels read at about the caption size; one wider than the screen scrolls sideways, and a phone turned sideways shows it whole.
const OPENED_SCALE = 0.75;

export function DocumentFigure({
  src,
  alt,
  width,
  height,
  caption,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  caption: ReactNode;
}) {
  const shrunk = useMediaQuery(SHRUNK_FIGURE_QUERY);
  const [open, setOpen] = useState(false);
  const image = <Image src={src} alt={alt} width={width} height={height} loading="eager" />;
  const figureCaption =
    caption == null ? null : (
      <span className={styles.figureCaption} aria-hidden="true">
        {caption}
      </span>
    );

  return (
    <span className={styles.figure}>
      <span className={styles.figureViewport} role="region" aria-label="Illustration">
        {shrunk ? (
          <button
            type="button"
            className={styles.figureEnlarge}
            aria-label={`Enlarge illustration: ${alt}`}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            {image}
            <Maximize2 size={16} aria-hidden="true" />
          </button>
        ) : (
          image
        )}
      </span>
      {figureCaption}
      {/* Figures sit inside Markdown paragraphs, which cannot hold a dialog, so it opens at the end of the body. */}
      {open
        ? createPortal(
            <ScreenDialog label="Illustration" onClose={() => setOpen(false)}>
              {/* A figure wider than the screen pans here, so the keyboard needs a stop on it. */}
              <span
                className={styles.figureDialogViewport}
                role="region"
                aria-label="Enlarged illustration"
                tabIndex={0}
              >
                <Image
                  src={src}
                  alt={alt}
                  width={width}
                  height={height}
                  loading="eager"
                  style={{ width: `max(${width * OPENED_SCALE}px, min(100%, ${width}px))` }}
                />
              </span>
              {figureCaption}
            </ScreenDialog>,
            document.body,
          )
        : null}
    </span>
  );
}
