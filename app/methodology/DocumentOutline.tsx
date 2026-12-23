"use client";

/** The sections of the page being read: which one the reader is in, and the rail that lists them, drawn as the dashboard rail's flight path turned vertical. */

import { useEffect, useRef, useState } from "react";

import { clamp01 } from "../../src/model-atlas/math-utils";
import type { TableOfContentsItem } from "./documents";
import { ScoreText } from "./ScoreText";

import styles from "./methodology.module.css";

export const DOCUMENT_TITLE_ID = "document-title";

// A heading counts as reached a little below where a followed link seats it, so a link always lights its own section and never a subheading right beneath.
const ACTIVATION_LINE = 120;
// Over this share of the final viewport of scroll, the star glides on to the last section.
const FINISH_SHARE = 0.5;

type Reading = {
  /** Index into the outline, or -1 above the first heading. */
  section: number;
  titleVisible: boolean;
};

/** Where the reader is, updated only when a heading is crossed or the title leaves the window. */
export function useReading(items: TableOfContentsItem[]): Reading {
  const [reading, setReading] = useState<Reading>({ section: -1, titleVisible: true });

  useEffect(() => {
    const anchors = sectionAnchors(items);
    const title = document.getElementById(DOCUMENT_TITLE_ID);
    return onScrollFrame(() => {
      const section = readingPosition(anchors).reached;
      const titleVisible = title == null || title.getBoundingClientRect().bottom > 0;
      setReading((current) =>
        current.section === section && current.titleVisible === titleVisible
          ? current
          : { section, titleVisible },
      );
    });
  }, [items]);

  return reading;
}

/** The section headings above an outline entry, outermost first and ending with the entry itself. */
export function sectionPath(items: TableOfContentsItem[], section: number): TableOfContentsItem[] {
  const item = items[section];
  if (item == null) return [];
  if (item.level === 2) return [item];
  const parent = items
    .slice(0, section)
    .reverse()
    .find(({ level }) => level === 2);
  return parent == null ? [item] : [parent, item];
}

/**
 * The page's sections, with subsections shown only for the section being read, so a long page's outline stays about as tall as a short one's.
 * The star travels the rail continuously with the scroll, from waypoint to waypoint as each heading is reached, and rests on the last section at the page's scroll limit.
 * Its position is written as a CSS variable, so scrolling never re-renders the outline.
 */
export function DocumentOutline({
  items,
  section,
}: {
  items: TableOfContentsItem[];
  section: number;
}) {
  const railRef = useRef<HTMLOListElement>(null);
  const [current] = sectionPath(items, section);

  useEffect(() => {
    const rail = railRef.current;
    const anchors = sectionAnchors(items);
    if (rail == null || anchors.length === 0) return;
    const links = Array.from(rail.querySelectorAll<HTMLAnchorElement>("a"));
    if (links.length !== anchors.length) return;
    const moveStar = () => {
      const waypoints = links.map((link) => link.offsetTop);
      rail.style.setProperty(
        "--outline-star",
        `${starPosition(readingPosition(anchors), waypoints).toFixed(1)}px`,
      );
    };
    // Opening a section's subsections moves the rows below it, and the star with them.
    const observer = new ResizeObserver(moveStar);
    observer.observe(rail);
    const stop = onScrollFrame(moveStar);
    return () => {
      observer.disconnect();
      stop();
    };
  }, [items]);

  // The navigation scrolls within itself only when the current row has left its view, and then centres it.
  useEffect(() => {
    const scroller = railRef.current?.closest<HTMLElement>("[data-contents]");
    const row = railRef.current?.querySelector<HTMLElement>('a[aria-current="location"]');
    if (scroller == null || row == null) return;
    const view = scroller.getBoundingClientRect();
    const { top, bottom } = row.getBoundingClientRect();
    if (top < view.top || bottom > view.bottom) {
      scroller.scrollTop += (top + bottom - view.top - view.bottom) / 2;
    }
  }, [section]);

  const link = (item: TableOfContentsItem) => {
    const index = items.indexOf(item);
    return (
      <a
        href={`#${item.id}`}
        data-reached={index <= section}
        aria-current={index === section ? "location" : undefined}
      >
        <ScoreText>{item.label}</ScoreText>
      </a>
    );
  };

  return (
    <ol ref={railRef} className={styles.outline} aria-label="On this page">
      {sectionTree(items).map(({ item, children }) => (
        <li key={item.id} data-open={item === current}>
          {link(item)}
          {children.length > 0 && (
            <div className={styles.outlineChildren}>
              <ol>
                {children.map((child) => (
                  <li key={child.id}>{link(child)}</li>
                ))}
              </ol>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

function sectionTree(items: TableOfContentsItem[]) {
  const tree: { item: TableOfContentsItem; children: TableOfContentsItem[] }[] = [];
  for (const item of items) {
    const parent = tree.at(-1);
    if (item.level === 2 || parent == null) tree.push({ item, children: [] });
    else parent.children.push(item);
  }
  return tree;
}

function sectionAnchors(items: TableOfContentsItem[]) {
  return items.flatMap(({ id }) => {
    const anchor = document.getElementById(id);
    return anchor == null ? [] : [anchor];
  });
}

function readingPosition(anchors: HTMLElement[]) {
  const offsets = anchors.map((heading) => heading.getBoundingClientRect().top - ACTIVATION_LINE);
  const remaining = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
  const last = offsets.length - 1;
  let reached = -1;
  while (reached < last && offsets[reached + 1]! <= 0) reached += 1;
  if (remaining <= 1) reached = last;
  return { reached, offsets, remaining };
}

function starPosition(
  { reached, offsets, remaining }: ReturnType<typeof readingPosition>,
  waypoints: number[],
) {
  const last = waypoints.length - 1;
  const natural =
    reached === -1
      ? waypoints[0]!
      : reached === last
        ? waypoints[last]!
        : waypoints[reached]! +
          (waypoints[reached + 1]! - waypoints[reached]!) *
            clamp01(-offsets[reached]! / (offsets[reached + 1]! - offsets[reached]!));
  // Short final sections never reach the line, so the last half-screen carries the star to the last section.
  const finish = clamp01(1 - remaining / (window.innerHeight * FINISH_SHARE));
  return natural + (waypoints[last]! - natural) * finish;
}

/** Run now, then at most once per frame while the window scrolls or resizes, or the page reflows, as it does when the contents are hidden. */
function onScrollFrame(update: () => void) {
  let frame: number | null = null;
  const schedule = () => {
    frame ??= window.requestAnimationFrame(() => {
      frame = null;
      update();
    });
  };
  update();
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  const reflow = new ResizeObserver(schedule);
  reflow.observe(document.body);
  return () => {
    reflow.disconnect();
    if (frame != null) window.cancelAnimationFrame(frame);
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
  };
}
