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

// Every group starts open, so each page is one tap away.
const GROUPS: DocumentSlug[] = DOCUMENTS.flatMap((item) =>
  DOCUMENTS.some((child) => child.parent === item.slug) ? [item.slug] : [],
);

/** A group the reader collapses stays collapsed until they enter one of its pages. */
export function DocumentNavigation({
  activeDocument,
  outline,
  titles,
}: {
  activeDocument: DocumentSlug;
  outline: TableOfContentsItem[];
  titles: Record<DocumentSlug, string>;
}) {
  const activeGroup = documentGroup(activeDocument);
  const [expanded, setExpanded] = useState(GROUPS);

  useEffect(() => {
    setExpanded((current) => (current.includes(activeGroup) ? current : [...current, activeGroup]));
  }, [activeDocument, activeGroup]);

  return (
    <aside
      className={styles.documentNavigation}
      id="document-navigation"
      aria-label="Document navigation"
    >
      <nav className={styles.documentSwitcher} aria-label="Documents">
        <ul>
          {DOCUMENTS.filter((item) => item.parent === null).map((item) => (
            <li key={item.slug}>
              <div className={styles.documentRow}>
                <NavigationLink
                  href={documentHref(item.slug)}
                  aria-current={item.slug === activeDocument ? "page" : undefined}
                >
                  <span>
                    <ScoreText>{titles[item.slug]}</ScoreText>
                  </span>
                  <small>{item.description}</small>
                </NavigationLink>
                {DOCUMENTS.some((child) => child.parent === item.slug) ? (
                  <button
                    type="button"
                    className={styles.navigationIconButton}
                    aria-label={`${expanded.includes(item.slug) ? "Collapse" : "Expand"} ${item.title}`}
                    aria-expanded={expanded.includes(item.slug)}
                    aria-controls={`document-children-${item.slug}`}
                    onClick={() =>
                      setExpanded((current) =>
                        current.includes(item.slug)
                          ? current.filter((slug) => slug !== item.slug)
                          : [...current, item.slug],
                      )
                    }
                  >
                    {expanded.includes(item.slug) ? (
                      <ChevronDown aria-hidden="true" />
                    ) : (
                      <ChevronRight aria-hidden="true" />
                    )}
                  </button>
                ) : null}
              </div>
              {DOCUMENTS.some((child) => child.parent === item.slug) ? (
                <ul id={`document-children-${item.slug}`} hidden={!expanded.includes(item.slug)}>
                  {DOCUMENTS.filter((child) => child.parent === item.slug).map((child) => (
                    <li key={child.slug}>
                      <NavigationLink
                        href={documentHref(child.slug)}
                        aria-current={child.slug === activeDocument ? "page" : undefined}
                      >
                        <span>
                          <ScoreText>{titles[child.slug]}</ScoreText>
                        </span>
                        <small>{child.description}</small>
                      </NavigationLink>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </nav>

      <DocumentOutline items={outline} />
    </aside>
  );
}
