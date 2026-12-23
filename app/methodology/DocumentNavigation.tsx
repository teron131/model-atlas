"use client";

/** The documentation's one list of contents: every page in reading order, with the sections of the current page opened beneath its name. */

import { NavigationLink } from "../shared/NavigationLink";
import { DocumentOutline } from "./DocumentOutline";
import { documentHref, DOCUMENTS, type DocumentSlug, type TableOfContentsItem } from "./documents";
import { ScoreText } from "./ScoreText";

import styles from "./methodology.module.css";

export function DocumentNavigation({
  id,
  activeDocument,
  outline,
  section,
  titles,
  onNavigate,
}: {
  id?: string;
  activeDocument: DocumentSlug;
  outline: TableOfContentsItem[];
  section: number;
  titles: Record<DocumentSlug, string>;
  onNavigate?: () => void;
}) {
  const pages = (parent: DocumentSlug | null) => {
    const siblings = DOCUMENTS.filter((item) => item.parent === parent);
    return siblings.length === 0 ? null : (
      <ul>
        {siblings.map(({ slug }) => (
          <li key={slug}>
            <NavigationLink
              className={styles.pageLink}
              href={documentHref(slug)}
              aria-current={slug === activeDocument ? "page" : undefined}
            >
              <ScoreText>{titles[slug]}</ScoreText>
            </NavigationLink>
            {slug === activeDocument && <DocumentOutline items={outline} section={section} />}
            {pages(slug)}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <nav
      id={id}
      className={styles.contents}
      data-contents
      aria-label="Contents"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (event.target instanceof Element && event.target.closest("a[href]")) onNavigate?.();
      }}
    >
      {pages(null)}
    </nav>
  );
}
