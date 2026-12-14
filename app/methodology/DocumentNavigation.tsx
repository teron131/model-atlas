"use client";

/** The documentation's one page navigation: the document tree and the on-page outline, shown beside the text on wide screens and above it on phones. */

import { ChevronDown, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

import { NavigationLink } from "../shared/NavigationLink";
import { DocumentOutline } from "./DocumentOutline";
import {
  documentGroup,
  documentHref,
  DOCUMENTS,
  type DocumentSlug,
  type TableOfContentsItem,
} from "./documents";
import { ScoreText } from "./ScoreText";

import styles from "./methodology.module.css";

const DOCUMENT_TREE = DOCUMENTS.filter((item) => item.parent === null).map((item) => ({
  item,
  children: DOCUMENTS.filter((child) => child.parent === item.slug),
}));
const GROUPS: DocumentSlug[] = DOCUMENT_TREE.filter(({ children }) => children.length > 0).map(
  ({ item }) => item.slug,
);

/** A group the reader collapses stays collapsed until they enter one of its pages. */
export function DocumentNavigation({
  activeDocument,
  outline,
  titles,
  readingIndex,
  onNavigate,
}: {
  activeDocument: DocumentSlug;
  outline: TableOfContentsItem[];
  titles: Record<DocumentSlug, string>;
  readingIndex: number | null;
  onNavigate: () => void;
}) {
  const activeGroup = documentGroup(activeDocument);
  const [expanded, setExpanded] = useState(GROUPS);
  const [showDocuments, setShowDocuments] = useState(false);
  const stacked = readingIndex != null;

  useEffect(() => {
    setExpanded((current) => (current.includes(activeGroup) ? current : [...current, activeGroup]));
  }, [activeDocument, activeGroup]);

  const documentLink = (item: (typeof DOCUMENTS)[number]) => (
    <NavigationLink
      href={documentHref(item.slug)}
      aria-current={item.slug === activeDocument ? "page" : undefined}
    >
      <span>
        <ScoreText>{titles[item.slug]}</ScoreText>
      </span>
      <small>{item.description}</small>
    </NavigationLink>
  );
  return (
    <aside
      className={styles.documentNavigation}
      id="document-navigation"
      aria-label="Document navigation"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (event.target instanceof Element && event.target.closest("a[href]")) onNavigate();
      }}
    >
      {stacked && (
        <div className={styles.navigationViews} role="group" aria-label="Navigation view">
          <button
            type="button"
            className="selection-choice"
            aria-pressed={!showDocuments}
            onClick={() => setShowDocuments(false)}
          >
            On this page
          </button>
          <button
            type="button"
            className="selection-choice"
            aria-pressed={showDocuments}
            onClick={() => setShowDocuments(true)}
          >
            Documents
          </button>
        </div>
      )}
      <nav
        className={styles.documentSwitcher}
        aria-label="Documents"
        hidden={stacked && !showDocuments}
      >
        <ul>
          {DOCUMENT_TREE.map(({ item, children }) => {
            const open = expanded.includes(item.slug);
            const childrenId = `document-children-${item.slug}`;
            return (
              <li key={item.slug}>
                <div className={styles.documentRow}>
                  {documentLink(item)}
                  {children.length > 0 && (
                    <button
                      type="button"
                      className={styles.navigationIconButton}
                      aria-label={`${open ? "Collapse" : "Expand"} ${item.title}`}
                      aria-expanded={open}
                      aria-controls={childrenId}
                      onClick={() =>
                        setExpanded((current) =>
                          current.includes(item.slug)
                            ? current.filter((slug) => slug !== item.slug)
                            : [...current, item.slug],
                        )
                      }
                    >
                      {open ? (
                        <ChevronDown aria-hidden="true" />
                      ) : (
                        <ChevronRight aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
                {children.length > 0 && (
                  <ul id={childrenId} hidden={!open}>
                    {children.map((child) => (
                      <li key={child.slug}>{documentLink(child)}</li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      {(!stacked || !showDocuments) && (
        <DocumentOutline items={outline} readingIndex={readingIndex} />
      )}
    </aside>
  );
}
