/** The methodology section's document registry: which docs/ files and illustrations it serves, and how their headings and relative links become the served pages' anchors and routes. Client navigation imports it, so it reads nothing from the benchmark catalog, whose Markdown conventions live in `catalog-markers.ts`. */

import { plainScoreText } from "./score-markers";

export const DOCUMENTS = [
  {
    slug: "methodology",
    source: "methodology/overview.md",
    title: "Methodology",
    description: "What the four scores mean and where to find the detailed method.",
    parent: null,
  },
  {
    slug: "intelligence-agentic",
    source: "methodology/intelligence-agentic.md",
    title: "Intelligence and Agentic",
    description: "Benchmark weights, aggregate indexes, evidence support, and token efficiency.",
    parent: "methodology",
  },
  {
    slug: "community",
    source: "methodology/community.md",
    title: "Community Indexes",
    description: "How public reports of using models become a bounded correction to Intelligence.",
    parent: "methodology",
  },
  {
    slug: "speed-value",
    source: "methodology/speed-value.md",
    title: "Speed and Value",
    description: "Prices, serving speed, peer comparisons, and resource efficiency.",
    parent: "methodology",
  },
  {
    slug: "imputation",
    source: "methodology/imputation.md",
    title: "Imputation",
    description: "How missing quality and resource measurements are estimated and validated.",
    parent: "methodology",
  },
  {
    slug: "sources",
    source: "methodology/sources.md",
    title: "Sources",
    description: "How rows from several sources become one result per benchmark and variant.",
    parent: "methodology",
  },
  {
    slug: "leaderboard-rules",
    source: "methodology/leaderboard-rules.md",
    title: "Leaderboard Rules",
    description: "Which models are listed, how they are ranked, and which scores are shown.",
    parent: "methodology",
  },
  {
    slug: "charts",
    source: "methodology/charts.md",
    title: "Charts",
    description: "What each dashboard chart draws, and relative cost, time, and tokens per task.",
    parent: "methodology",
  },
  {
    slug: "operations",
    source: "methodology/operations.md",
    title: "Shared Operations",
    description: "The scaling, weighted means, medians, ranks, and curves the scoring pages reuse.",
    parent: "methodology",
  },
  {
    slug: "standards",
    source: "standards.md",
    title: "Standards",
    description: "The evidence a benchmark needs to earn and keep a place in the portfolio.",
    parent: null,
  },
  {
    slug: "benchmarks",
    source: "benchmarks.md",
    title: "Benchmarks",
    description: "Which benchmarks contribute, what they measure, and how they are weighted.",
    parent: null,
  },
  {
    slug: "matching",
    source: "matching.md",
    title: "Matching",
    description: "How source results are matched to the correct model and reasoning effort.",
    parent: null,
  },
  {
    slug: "timeline",
    source: "timeline/overview.md",
    title: "Timeline",
    description:
      "How the Intelligence Index connects benchmark generations for historical comparison.",
    parent: null,
  },
  {
    slug: "timeline/calculation",
    source: "timeline/calculation.md",
    title: "Timeline Calculation",
    description: "Benchmark connections, combined evidence, typical miss, and index anchors.",
    parent: "timeline",
  },
] as const;

export type DocumentSlug = (typeof DOCUMENTS)[number]["slug"];

export type TableOfContentsItem = {
  id: string;
  label: string;
  level: 2 | 3;
};

const METHODOLOGY_ASSETS = {
  "linear-mapping.svg": { directory: "methodology", width: 760, height: 340 },
  "reference-balance.svg": { directory: "methodology", width: 760, height: 356 },
  "graph-laplacian.svg": { directory: "methodology", width: 760, height: 340 },
  "laplacian-link.svg": { directory: "methodology", width: 760, height: 268 },
  "fitted-ordering-mapping.svg": { directory: "methodology", width: 760, height: 344 },
  "resource-evidence-chain.svg": { directory: "methodology", width: 760, height: 444 },
  "resource-tier-shrinkage.svg": { directory: "methodology", width: 760, height: 350 },
  "relative-task-resources.svg": { directory: "methodology", width: 760, height: 352 },
  "common-variant-basket.svg": { directory: "methodology", width: 760, height: 290 },
  "pareto-highlights.svg": { directory: "methodology", width: 760, height: 470 },
  "matching-boundary.svg": { directory: "matching", width: 760, height: 300 },
  "matching-relative-cutoff.svg": { directory: "matching", width: 760, height: 460 },
  "agentic-token-modifier.svg": { directory: "methodology", width: 760, height: 384 },
  "token-rescale.svg": { directory: "methodology", width: 760, height: 436 },
  "normal-mad.svg": { directory: "methodology", width: 760, height: 380 },
  "weighted-mad.svg": { directory: "methodology", width: 760, height: 453 },
  "weighted-mad-points.svg": { directory: "methodology", width: 760, height: 500 },
  "score-combination.svg": { directory: "methodology", width: 760, height: 326 },
  "confidence.svg": { directory: "methodology", width: 760, height: 326 },
  "community-joint-target.svg": { directory: "methodology", width: 760, height: 450 },
  "index-overlap.svg": { directory: "methodology", width: 760, height: 238 },
  "resource-coverage.svg": { directory: "methodology", width: 760, height: 376 },
  "resource-agreement.svg": { directory: "methodology", width: 760, height: 460 },
  "calculation-overview.svg": { directory: "methodology", width: 760, height: 288 },
  "imputation-overview.svg": { directory: "methodology", width: 760, height: 354 },
  "weighted-mean.svg": { directory: "methodology", width: 760, height: 356 },
  "weighted-quantile-steps.svg": { directory: "methodology", width: 760, height: 400 },
  "weighted-ranks.svg": { directory: "methodology", width: 760, height: 296 },
  "effective-count-curve.svg": { directory: "methodology", width: 760, height: 370 },
  "smoothstep.svg": { directory: "methodology", width: 760, height: 404 },
  "quantile-imputation.svg": { directory: "methodology", width: 760, height: 388 },
  "effort-imputation.svg": { directory: "methodology", width: 760, height: 390 },
  "resource-effort-ratio.svg": { directory: "methodology", width: 760, height: 390 },
  "resource-residual.svg": { directory: "methodology", width: 760, height: 520 },
  "comparison-support.svg": { directory: "methodology", width: 760, height: 346 },
  "resource-efficiency-score.svg": { directory: "methodology", width: 760, height: 376 },
  "source-crosswalk.svg": { directory: "methodology", width: 760, height: 618 },
  "timeline-benchmark-links.svg": { directory: "timeline", width: 760, height: 294 },
  "timeline-labs.svg": { directory: "timeline", width: 760, height: 390 },
  "timeline-anchors.svg": { directory: "timeline", width: 760, height: 442 },
  "timeline-reference-extension.svg": { directory: "timeline", width: 760, height: 380 },
  "timeline-standard-scores.svg": { directory: "timeline", width: 760, height: 450 },
  "timeline-validation.svg": { directory: "timeline", width: 760, height: 380 },
  "timeline-typical-miss.svg": { directory: "timeline", width: 760, height: 348 },
  "timeline-successor.svg": { directory: "timeline", width: 760, height: 320 },
} as const;

type MethodologyAsset = keyof typeof METHODOLOGY_ASSETS;

export const METHODOLOGY_ASSET_NAMES = Object.keys(METHODOLOGY_ASSETS) as MethodologyAsset[];

export function isDocumentSlug(value: string): value is DocumentSlug {
  return DOCUMENTS.some((document) => document.slug === value);
}

export function isMethodologyAsset(value: string): value is MethodologyAsset {
  return Object.hasOwn(METHODOLOGY_ASSETS, value);
}

export function documentHref(slug: DocumentSlug): string {
  return slug === "methodology" ? "/methodology" : `/methodology/${slug}`;
}

/** Preserve score markers only if the plain heading matches the registry title: `# :score[Speed]` with title `Speed` → `:score[Speed]`. */
export function documentTitle(markdown: string, fallback: string): string {
  const title = /^# (.+)$/m.exec(markdown)?.[1];
  return title != null && plainScoreText(title) === fallback ? title : fallback;
}

/** Read level two and three headings without inline formatting for the sticky outline: `### **Speed**` → level 3, label `Speed`. */
export function tableOfContents(markdown: string): TableOfContentsItem[] {
  return markdown.split("\n").flatMap((line): TableOfContentsItem[] => {
    const match = /^(##|###) (.+)$/.exec(line);
    if (match == null) {
      return [];
    }
    const heading = match[2];
    if (heading == null) {
      return [];
    }
    const label = heading.replaceAll(/[`*_]/g, "").trim();
    return [
      {
        id: headingId(label),
        label,
        level: match[1] === "##" ? 2 : 3,
      },
    ];
  });
}

/** Anchor for a heading label, matching local Markdown links: `"Speed & Value: shared coverage"` → `"speed-value-shared-coverage"`. */
export function headingId(label: string): string {
  return plainScoreText(label)
    .toLowerCase()
    .replaceAll(/[^a-z0-9\s-]/g, "")
    .trim()
    .replaceAll(/\s+/g, "-")
    .replaceAll(/-+/g, "-");
}

/** Links to a registered document become its public route, others pass through: from `intelligence-agentic`, `../matching.md#relative-cutoff` → `/methodology/matching#relative-cutoff`. */
export function documentLink(href: string, document: DocumentSlug): string {
  if (href.startsWith("#")) {
    return href;
  }
  const resolved = new URL(href, `https://docs.local/${documentEntry(document).source}`);
  const target = DOCUMENTS.find((item) => `/${item.source}` === resolved.pathname);
  if (resolved.origin !== "https://docs.local" || target == null) {
    return href;
  }
  return `${documentHref(target.slug)}${resolved.search}${resolved.hash}`;
}

export function documentAssetPath(asset: MethodologyAsset): string {
  return `assets/${METHODOLOGY_ASSETS[asset].directory}/${asset}`;
}

/** The registered illustration a Markdown image path names, or `null` for any other image. */
export function methodologyAsset(source: string): MethodologyAsset | null {
  const asset = /^(?:\.\.\/)?assets\/(?:methodology|matching|timeline)\/([a-z0-9-]+\.svg)$/.exec(
    source,
  )?.[1];
  return asset != null && isMethodologyAsset(asset) ? asset : null;
}

export function documentImageSize(source: string): {
  width: number;
  height: number;
} {
  const asset = methodologyAsset(source);
  return asset == null ? { width: 720, height: 420 } : METHODOLOGY_ASSETS[asset];
}

function documentEntry(slug: DocumentSlug) {
  const document = DOCUMENTS.find((entry) => entry.slug === slug);
  if (document == null) throw new Error(`Unknown document ${slug}`);
  return document;
}
