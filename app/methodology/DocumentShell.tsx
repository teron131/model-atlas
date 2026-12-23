"use client";

/** Documentation shell: the document title on the sky, then one research plane holding the bar, the contents, and the text. */

import { ArrowUp, ListTree } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useState } from "react";

import { ModelAtlasHeader } from "../shared/ModelAtlasHeader";
import { NavigationLink } from "../shared/NavigationLink";
import { updateOverflowEdges } from "../shared/use-horizontal-choice";
import { DocumentNavigation } from "./DocumentNavigation";
import { DOCUMENT_TITLE_ID, sectionPath, useReading } from "./DocumentOutline";
import type { DocumentSlug, TableOfContentsItem } from "./documents";
import { ScoreText } from "./ScoreText";
import { ScreenDialog } from "./ScreenDialog";

import styles from "./methodology.module.css";

const NAVIGATION_STORAGE_KEY = "model-atlas-document-navigation-open";
const NAVIGATION_ID = "document-navigation";

/**
 * One bar stays over the text. Beneath the title it says what the page covers, and once the title has scrolled away it says where the reader is, so no heading has to stay pinned.
 * Wide screens keep the contents beside the text and can hide them; phones open them over the page, which holds its place underneath.
 */
export function DocumentShell({
  children,
  activeDocument,
  description,
  outline,
  titles,
}: {
  children: ReactNode;
  activeDocument: DocumentSlug;
  description: string;
  outline: TableOfContentsItem[];
  titles: Record<DocumentSlug, string>;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const { section, titleVisible } = useReading(outline);
  const sections = sectionPath(outline, section);
  const current = outline[section];

  useArticleOverflow(activeDocument);

  // The stored choice is read after hydration, before the first paint.
  useLayoutEffect(() => {
    try {
      setSidebarOpen(window.localStorage.getItem(NAVIGATION_STORAGE_KEY) !== "false");
    } catch {}
  }, []);

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
    try {
      window.localStorage.setItem(NAVIGATION_STORAGE_KEY, String(!sidebarOpen));
    } catch {}
  };

  const navigation = { activeDocument, outline, section, titles };

  return (
    <main className={`document-main ${styles.page}`}>
      <ModelAtlasHeader page="methodology" />
      <h1
        id={DOCUMENT_TITLE_ID}
        className={`dashboard-section-title ${styles.documentTitle}`}
        tabIndex={-1}
      >
        <span>
          <ScoreText>{titles[activeDocument]}</ScoreText>
        </span>
      </h1>
      <div
        className={`research-plane ${styles.documentLayout}`}
        data-sidebar={sidebarOpen ? "open" : "closed"}
      >
        <div className={styles.bar}>
          <button
            type="button"
            className={styles.sidebarToggle}
            title={sidebarOpen ? "Hide contents" : "Show contents"}
            aria-controls={sidebarOpen ? NAVIGATION_ID : undefined}
            aria-expanded={sidebarOpen}
            onClick={toggleSidebar}
          >
            <ListTree aria-hidden="true" />
            Contents
          </button>
          {titleVisible ? (
            <p className={styles.place}>{description}</p>
          ) : (
            <>
              <nav className={styles.place} aria-label="Current section">
                <a href={`#${DOCUMENT_TITLE_ID}`}>
                  <ScoreText>{titles[activeDocument]}</ScoreText>
                </a>
                {sections.map(({ id, label }) => (
                  <a key={id} href={`#${id}`}>
                    <ScoreText>{label}</ScoreText>
                  </a>
                ))}
              </nav>
              <NavigationLink className={styles.leaderboardLink} href="/">
                Leaderboard
              </NavigationLink>
            </>
          )}
          <button
            type="button"
            className={styles.contentsButton}
            aria-haspopup="dialog"
            onClick={() => setDialogOpen(true)}
          >
            <ListTree aria-hidden="true" />
            {current == null ? (
              <span>Contents</span>
            ) : (
              <>
                <span className="visually-hidden">Contents, now in </span>
                <span>
                  <ScoreText>{current.label}</ScoreText>
                </span>
              </>
            )}
          </button>
        </div>

        {sidebarOpen && (
          <aside className={styles.sidebar}>
            <DocumentNavigation id={NAVIGATION_ID} {...navigation} />
          </aside>
        )}
        {children}
      </div>
      {dialogOpen && (
        <ScreenDialog
          label="Contents"
          actions={
            <NavigationLink className="header-route" href="/">
              Leaderboard
            </NavigationLink>
          }
          onClose={() => setDialogOpen(false)}
        >
          <DocumentNavigation {...navigation} onNavigate={() => setDialogOpen(false)} />
        </ScreenDialog>
      )}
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
  const scrollToPageTop = () => {
    window.scrollTo({ top: 0 });
    // The button hides at the top, so the keyboard continues from the title.
    document.getElementById(DOCUMENT_TITLE_ID)?.focus({ preventScroll: true });
  };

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
