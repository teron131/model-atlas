"use client";

/** Documentation shell: the document title on the sky, then one research plane holding the navigation bar, the navigation it opens, and the text. */

import { ArrowUp, ChevronDown, ListTree } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

import { ModelAtlasHeader } from "../shared/ModelAtlasHeader";
import { updateOverflowEdges } from "../shared/use-horizontal-choice";
import { DocumentNavigation } from "./DocumentNavigation";
import { readingSection } from "./DocumentOutline";
import { documentGroup, type DocumentSlug, type TableOfContentsItem } from "./documents";
import { ScoreText } from "./ScoreText";

import styles from "./methodology.module.css";

const NAVIGATION_STORAGE_KEY = "model-atlas-document-navigation-open";
// Matches the stylesheet breakpoint where shown navigation stacks above the text instead of sitting beside it.
const STACKED_NAVIGATION_QUERY = "(max-width: 719px)";
type Navigation = { mode: "wide" | "closed" } | { mode: "stacked"; section: number };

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
  const [navigation, setNavigation] = useState<Navigation>({ mode: "wide" });
  const navigationOpen = navigation.mode !== "closed";
  const toggle = useRef<HTMLButtonElement>(null);
  const resumeAt = useRef<number | null>(null);

  useArticleOverflow(activeDocument);

  const toggleNavigation = () => {
    if (window.matchMedia(STACKED_NAVIGATION_QUERY).matches) {
      if (navigationOpen) {
        setNavigation({ mode: "closed" });
      } else {
        resumeAt.current = window.scrollY;
        setNavigation({ mode: "stacked", section: readingSection(outline) });
      }
      return;
    }
    const next = !navigationOpen;
    setNavigation({ mode: next ? "wide" : "closed" });
    try {
      window.localStorage.setItem(NAVIGATION_STORAGE_KEY, String(next));
    } catch {}
  };

  // Only the docked sidebar remembers its visibility across pages and orientation changes.
  useLayoutEffect(() => {
    const media = window.matchMedia(STACKED_NAVIGATION_QUERY);
    const sync = () => {
      resumeAt.current = null;
      let stored: string | null = null;
      try {
        stored = window.localStorage.getItem(NAVIGATION_STORAGE_KEY);
      } catch {}
      setNavigation({ mode: media.matches || stored === "false" ? "closed" : "wide" });
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [activeDocument]);

  // The phone menu lives above the article. Dismissing it returns to the passage, while following a link leaves positioning to the browser.
  useLayoutEffect(() => {
    if (navigation.mode === "stacked") {
      const menu = document.getElementById("document-navigation");
      if (menu && menu.getBoundingClientRect().top < (toggle.current?.offsetHeight ?? 0)) {
        menu.scrollIntoView({ block: "start", behavior: "instant" });
      }
    } else if (resumeAt.current != null) {
      window.scrollTo({ top: resumeAt.current, behavior: "instant" });
      resumeAt.current = null;
    }
  }, [navigation]);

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
        data-navigation={navigation.mode}
        onKeyDown={(event) => {
          if (navigation.mode === "stacked" && event.key === "Escape") {
            setNavigation({ mode: "closed" });
            toggle.current?.focus({ preventScroll: true });
          }
        }}
        className={`research-plane ${styles.documentLayout}`}
      >
        <div className={styles.documentNav}>
          <button
            ref={toggle}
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
            <ChevronDown className={styles.disclosure} aria-hidden="true" />
          </button>
        </div>

        {navigationOpen ? (
          <DocumentNavigation
            activeDocument={activeDocument}
            outline={outline}
            titles={titles}
            readingIndex={navigation.mode === "stacked" ? navigation.section : null}
            onNavigate={() => {
              if (navigation.mode === "stacked") {
                resumeAt.current = null;
                setNavigation({ mode: "closed" });
              }
            }}
          />
        ) : null}
        {children}
      </div>
      <BackToTop />
    </main>
  );
}

function useArticleOverflow(activeDocument: DocumentSlug) {
  // Long equations, tables and figures pan within the text. Only the ones that overflow need a keyboard stop.
  useEffect(() => {
    const viewports = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.document-main article :is(.katex-display, [role="region"], pre)',
      ),
    );
    const update = (viewport: HTMLElement) => {
      updateOverflowEdges(viewport);
      if (viewport.scrollWidth > viewport.clientWidth + 1) viewport.tabIndex = 0;
      else viewport.removeAttribute("tabindex");
    };
    const observer = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        if (target instanceof HTMLElement) update(target);
      }
    });
    const onScroll = (event: Event) => {
      if (event.currentTarget instanceof HTMLElement) updateOverflowEdges(event.currentTarget);
    };
    for (const viewport of viewports) {
      observer.observe(viewport);
      viewport.addEventListener("scroll", onScroll, { passive: true });
    }
    return () => {
      observer.disconnect();
      for (const viewport of viewports) viewport.removeEventListener("scroll", onScroll);
    };
  }, [activeDocument]);
}

function BackToTop() {
  const [visible, setVisible] = useState(false);
  // Wherever the plane fills the window the button covers the ends of text lines, so it shows only while the reader scrolls back up past the first screen.
  useEffect(() => {
    let lastY = window.scrollY;
    const updateVisibility = () => {
      const y = window.scrollY;
      setVisible(y > 480 && y < lastY);
      lastY = y;
    };
    window.addEventListener("scroll", updateVisibility, { passive: true });
    return () => window.removeEventListener("scroll", updateVisibility);
  }, []);

  // The page's scroll-behavior decides whether the return glides, so reduced motion jumps.
  const scrollToPageTop = () => window.scrollTo({ top: 0 });

  return (
    <button
      className={`${styles.backToTop} ${visible ? styles.backToTopVisible : ""}`}
      type="button"
      aria-label="Back to top"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onClick={scrollToPageTop}
    >
      <ArrowUp aria-hidden="true" />
    </button>
  );
}
