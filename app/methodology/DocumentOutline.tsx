"use client";

/** Scroll-synchronized navigation tree for the active methodology document, drawn as the dashboard rail's flight path turned vertical. */

import { useEffect, useRef, useState } from "react";

import { clamp01 } from "../../src/model-atlas/math-utils";
import type { TableOfContentsItem } from "./documents";
import { ScoreText } from "./ScoreText";

import styles from "./methodology.module.css";

// A heading counts as reached once it rises past this share of the viewport.
const ACTIVATION_LINE = 0.22;
// Each waypoint sits on the rail beside its link's first text line.
const WAYPOINT_OFFSET = 16;
// Over this share of the final viewport of scroll, the star glides on to the last section.
const FINISH_SHARE = 0.5;

function sectionAnchors(items: TableOfContentsItem[]) {
  return items.flatMap(({ id }) => {
    const anchor = document.getElementById(id);
    return anchor == null ? [] : [anchor];
  });
}

function readingPosition(anchors: HTMLElement[]) {
  const line = window.innerHeight * ACTIVATION_LINE;
  const offsets = anchors.map((heading) => heading.getBoundingClientRect().top - line);
  const remaining = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
  const last = offsets.length - 1;
  let reached = -1;
  while (reached < last && offsets[reached + 1]! <= 0) reached += 1;
  if (remaining <= 1) reached = last;
  return { reached, offsets, remaining };
}

/** Capture the section before the phone moves to the navigation above the article. */
export function readingSection(items: TableOfContentsItem[]) {
  return Math.max(0, readingPosition(sectionAnchors(items)).reached);
}

function outlinePosition(anchors: HTMLElement[], waypoints: number[]) {
  const { reached, offsets, remaining } = readingPosition(anchors);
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
  return { reached, position: natural + (waypoints[last]! - natural) * finish };
}

/**
 * The star travels the outline rail continuously with the scroll, from waypoint to waypoint as each heading reaches the activation line, and rests on the last section at the page's scroll limit.
 * Positions are written as CSS variables on the rail, so scrolling never re-renders the outline; only crossing a heading updates the current section.
 */
export function DocumentOutline({
  items,
  readingIndex,
}: {
  items: TableOfContentsItem[];
  readingIndex: number | null;
}) {
  const railRef = useRef<HTMLOListElement>(null);
  const [activeId, setActiveId] = useState(items[readingIndex ?? 0]?.id ?? "");

  useEffect(() => {
    const rail = railRef.current;
    const headings = sectionAnchors(items);
    if (rail == null || headings.length === 0) {
      return;
    }
    const links = Array.from(rail.querySelectorAll<HTMLAnchorElement>("a"));
    if (links.length !== headings.length) return;
    let frame: number | null = null;
    const update = () => {
      frame = null;
      const waypoints = links.map((link) => link.offsetTop + WAYPOINT_OFFSET);
      const { reached, position } =
        readingIndex == null
          ? outlinePosition(headings, waypoints)
          : { reached: readingIndex, position: waypoints[readingIndex]! };
      rail.style.setProperty("--outline-star", `${position.toFixed(1)}px`);
      links.forEach((link, index) => {
        link.dataset.reached = String(index <= reached);
      });
      setActiveId(items[Math.max(0, reached)]!.id);
    };
    const schedule = () => {
      if (frame == null) frame = window.requestAnimationFrame(update);
    };
    update();
    if (readingIndex == null) window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame != null) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [items, readingIndex]);

  useEffect(() => {
    const rail = railRef.current;
    const navigation = rail?.closest<HTMLElement>("#document-navigation");
    const activeLink = rail?.querySelector<HTMLAnchorElement>('a[aria-current="location"]');
    if (
      navigation == null ||
      activeLink == null ||
      navigation.scrollHeight <= navigation.clientHeight
    ) {
      return;
    }
    // Only the outline's own viewport should move when the current link changes.
    const linkBounds = activeLink.getBoundingClientRect();
    const top = navigation.getBoundingClientRect().top + navigation.clientTop;
    const bottom = top + navigation.clientHeight;
    if (linkBounds.top < top) navigation.scrollTop += linkBounds.top - top;
    else if (linkBounds.bottom > bottom) navigation.scrollTop += linkBounds.bottom - bottom;
  }, [activeId]);

  return (
    <nav className={styles.outline} aria-label="On this page">
      {readingIndex == null && <p className={styles.railLabel}>On this page</p>}
      <ol ref={railRef}>
        {items.map((item) => (
          <li key={item.id} data-level={item.level}>
            <a href={`#${item.id}`} aria-current={item.id === activeId ? "location" : undefined}>
              <ScoreText>{item.label}</ScoreText>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
