/** Server-rendered reading surface for repository documentation. */

import "katex/dist/katex.min.css";
import { unstable_rethrow } from "next/navigation";

import benchmarks from "../../docs/benchmarks.md";
import matching from "../../docs/matching.md";
import charts from "../../docs/methodology/charts.md";
import community from "../../docs/methodology/community.md";
import imputation from "../../docs/methodology/imputation.md";
import intelligenceAgentic from "../../docs/methodology/intelligence-agentic.md";
import leaderboardRules from "../../docs/methodology/leaderboard-rules.md";
import operations from "../../docs/methodology/operations.md";
import methodologyOverview from "../../docs/methodology/overview.md";
import sources from "../../docs/methodology/sources.md";
import speedValue from "../../docs/methodology/speed-value.md";
import standards from "../../docs/standards.md";
import timelineCalculation from "../../docs/timeline/calculation.md";
import timeline from "../../docs/timeline/overview.md";
import { readRevalidatedPayload } from "../../src/model-atlas/database/runtime-snapshot";
import { NavigationLink } from "../shared/NavigationLink";
import { CATALOG_VERSIONS, fillVersionMarkers, hasVersionMarkers } from "./catalog-markers";
import {
  documentHref,
  DOCUMENTS,
  type DocumentSlug,
  documentTitle,
  tableOfContents,
} from "./documents";
import { DocumentShell } from "./DocumentShell";
import { MarkdownDocument } from "./MarkdownDocument";
import { ScoreText } from "./ScoreText";

import styles from "./methodology.module.css";

// Only documents quoting a served version depend on the snapshot's regeneration interval.
const VERSION_REVALIDATE_SECONDS = 3600;

const DOCUMENT_CONTENT = {
  standards,
  benchmarks,
  matching,
  methodology: methodologyOverview,
  timeline,
  "timeline/calculation": timelineCalculation,
  "intelligence-agentic": intelligenceAgentic,
  community,
  imputation,
  "speed-value": speedValue,
  "leaderboard-rules": leaderboardRules,
  charts,
  operations,
  sources,
};

const documentTitles = Object.fromEntries(
  DOCUMENTS.map((item) => [
    item.slug,
    documentTitle(DOCUMENT_CONTENT[item.slug].markdown, item.title),
  ]),
) as Record<DocumentSlug, string>;

export async function DocumentPage({ document }: { document: DocumentSlug }) {
  const { markdown, hash } = DOCUMENT_CONTENT[document];
  const content = hasVersionMarkers(markdown)
    ? fillVersionMarkers(markdown, { ...CATALOG_VERSIONS, ...(await servedVersions()) })
    : markdown;
  const outline = tableOfContents(markdown);
  const index = DOCUMENTS.findIndex((item) => item.slug === document);
  const { description } = DOCUMENTS[index]!;
  const neighbours = [
    { label: "Previous", rel: "prev", item: DOCUMENTS[index - 1] },
    { label: "Next", rel: "next", item: DOCUMENTS[index + 1] },
  ];

  return (
    <DocumentShell
      activeDocument={document}
      description={description}
      outline={outline}
      titles={documentTitles}
    >
      <article className={styles.article} data-document-hash={hash}>
        <MarkdownDocument markdown={content} document={document} />
        <nav className={styles.pageSequence} aria-label="Reading order">
          {neighbours.map(({ label, rel, item }) =>
            item == null ? null : (
              <NavigationLink key={rel} href={documentHref(item.slug)} rel={rel}>
                <small>{label}</small>
                <strong>
                  <ScoreText>{documentTitles[item.slug]}</ScoreText>
                </strong>
                <span>{item.description}</span>
              </NavigationLink>
            ),
          )}
        </nav>
      </article>
    </DocumentShell>
  );
}

/** Documentation stays renderable with catalog versions when the served snapshot is unreachable, such as during an offline build. */
async function servedVersions(): Promise<Readonly<Record<string, string>>> {
  try {
    return (
      (await readRevalidatedPayload(VERSION_REVALIDATE_SECONDS)).metadata.benchmark_versions ?? {}
    );
  } catch (error) {
    unstable_rethrow(error);
    console.warn("Documentation versions fell back to catalog versions", error);
    return {};
  }
}
