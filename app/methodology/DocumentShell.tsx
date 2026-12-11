"use client";

/** Documentation shell: the document title on the sky, then one research plane holding the navigation bar, the navigation it opens, and the text. */

import { ArrowUp, ListTree } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useState } from "react";

import { ModelAtlasHeader } from "../shared/ModelAtlasHeader";
import { DocumentNavigation } from "./DocumentNavigation";
import { documentGroup, type DocumentSlug, type TableOfContentsItem } from "./documents";
import { ScoreText } from "./ScoreText";

import styles from "./methodology.module.css";

const NAVIGATION_STORAGE_KEY = "model-atlas-document-navigation-open";
// Matches the stylesheet breakpoint where shown navigation stacks above the text instead of sitting beside it.
const STACKED_NAVIGATION_QUERY = "(max-width: 719px)";

/**
 * The documentation has two modes, navigation shown or hidden, switched at every width by the bar above the text, which names the current page.
 * Shown navigation sits beside the text on wide screens and above it on phones; it never overlays the page.
 */
export function DocumentShell({
  children,
  activeDocument,
  outline,
  titles,
}: {
  children: ReactNode;
  activeDocument: DocumentSlug;
  outline: TableOfContentsItem[];
  titles: Record<DocumentSlug, string>;
}) {
  const activeGroup = documentGroup(activeDocument);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [navigationOpen, setNavigationOpen] = useState(false);
  // Only a wide screen's toggles are remembered, so a phone's choice never hides navigation beside the text.
  const toggleNavigation = () => {
    const next = !navigationOpen;
    setNavigationOpen(next);
    if (window.matchMedia(STACKED_NAVIGATION_QUERY).matches) return;
    try {
      window.localStorage.setItem(NAVIGATION_STORAGE_KEY, String(next));
    } catch {}
  };

  // Phones start every page with navigation hidden, since above the text it would push the text below the fold, so choosing a page there closes it; wide screens show it unless the reader hid it.
  useLayoutEffect(() => {
    if (window.matchMedia(STACKED_NAVIGATION_QUERY).matches) {
      setNavigationOpen(false);
      return;
    }
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(NAVIGATION_STORAGE_KEY);
    } catch {}
    setNavigationOpen(stored !== "false");
  }, [activeDocument]);

  // Opened from a phone's bar deep in a page, the stacked navigation lands above the window, so it is brought into view.
  useEffect(() => {
    const navigation = document.getElementById("document-navigation");
    if (navigationOpen && navigation != null && navigation.getBoundingClientRect().top < 0) {
      navigation.scrollIntoView({ block: "start" });
    }
  }, [navigationOpen]);

  // Wherever the plane fills the window the button covers the ends of text lines, so it shows only while the reader scrolls back up past the first screen.
  useEffect(() => {
    let lastY = window.scrollY;
    const updateVisibility = () => {
      const y = window.scrollY;
      setShowBackToTop(y > 480 && y < lastY);
      lastY = y;
    };
    window.addEventListener("scroll", updateVisibility, { passive: true });
    return () => window.removeEventListener("scroll", updateVisibility);
  }, []);

  // The page's scroll-behavior decides whether the return glides, so reduced motion jumps.
  const scrollToPageTop = () => window.scrollTo({ top: 0 });

  return (
    <main className={`document-main ${styles.page}`}>
      <ModelAtlasHeader page="methodology" />
      {/* The document opens on the sky like a dashboard region; its navigation and text share one plane below. */}
      <h1 className={`dashboard-section-title ${styles.documentTitle}`}>
        <span>
          <ScoreText>{titles[activeDocument]}</ScoreText>
        </span>
      </h1>
      <div
        className={`research-plane ${styles.documentLayout} ${
          navigationOpen ? styles.documentLayoutWithNavigation : ""
        }`}
      >
        <div className={styles.documentNav}>
          <button
            type="button"
            className={styles.contentsToggle}
            title={navigationOpen ? "Hide navigation" : "Show navigation"}
            aria-controls="document-navigation"
            aria-expanded={navigationOpen}
            onClick={toggleNavigation}
          >
            <ListTree aria-hidden="true" />
            <span className="visually-hidden">
              {navigationOpen ? "Hide navigation: " : "Show navigation: "}
            </span>
            <span className={styles.crumb}>
              {activeGroup === activeDocument ? null : (
                <>
                  <span>
                    <ScoreText>{titles[activeGroup]}</ScoreText>
                  </span>
                  <span aria-hidden="true">›</span>
                </>
              )}
              <span>
                <ScoreText>{titles[activeDocument]}</ScoreText>
              </span>
            </span>
          </button>
        </div>

        {children}
        {navigationOpen ? (
          <DocumentNavigation activeDocument={activeDocument} outline={outline} titles={titles} />
        ) : null}
      </div>
      <button
        className={`${styles.backToTop} ${showBackToTop ? styles.backToTopVisible : ""}`}
        type="button"
        aria-label="Back to top"
        aria-hidden={!showBackToTop}
        tabIndex={showBackToTop ? 0 : -1}
        onClick={scrollToPageTop}
      >
        <ArrowUp aria-hidden="true" />
      </button>
    </main>
  );
}
