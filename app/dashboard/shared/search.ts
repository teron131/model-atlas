/** Dashboard metadata search combines exact and wildcard matching with Fuse.js typo tolerance across identity and context fields. */

import Fuse from "fuse.js";

const MIN_QUERY_TERM_COVERAGE = 0.6;
const MIN_RELATIVE_SEARCH_SCORE = 0.2;

/** `primary` and `context` are read once per array or object: one passed again is searched as it was first read, so a caller must not change it in place. */
export type SearchDocument<T> = {
  value: T;
  primary: unknown;
  context?: unknown;
};

type SearchPattern = {
  expression: RegExp;
  prefixExpression: RegExp | null;
  fuzzyTerm: string | null;
};

type SearchQuery = {
  text: string;
  expression: RegExp;
  patterns: SearchPattern[];
};

type SearchText = {
  values: string[];
  fuzzyIndex?: Fuse<string>;
};

type PreparedSearchDocument<T> = {
  document: SearchDocument<T>;
  primary: SearchText;
  context: SearchText;
};

type ScoredSearchDocument<T> = {
  document: SearchDocument<T>;
  coverage: number;
  score: number;
};

/** Match comma-separated alternatives independently under the weighted keyword policy, preserving display order without duplicates. */
export function filterSearchDocuments<T>(
  query: string,
  documents: readonly SearchDocument<T>[],
): T[] {
  const searches = query
    .split(",")
    .map(buildSearchQuery)
    .filter((search) => search != null);
  if (searches.length === 0) {
    return documents.map(({ value }) => value);
  }
  const prepared = documents.map((document) => ({
    document,
    primary: prepareSearchText(document.primary),
    context: prepareSearchText(document.context),
  }));
  const matches = new Set<SearchDocument<T>>();
  for (const search of searches) {
    const scored = prepared
      .map((document) => scoreSearchDocument(document, search))
      .filter((candidate) => candidate.coverage >= MIN_QUERY_TERM_COVERAGE && candidate.score > 0);
    const maxScore = Math.max(0, ...scored.map(({ score }) => score));
    for (const { document, score } of scored) {
      if (score >= maxScore * MIN_RELATIVE_SEARCH_SCORE) {
        matches.add(document);
      }
    }
  }
  return documents.filter((document) => matches.has(document)).map(({ value }) => value);
}

export function hasSearchQuery(query: string): boolean {
  return query.split(",").some((alternative) => alternative.trim().length > 0);
}

function buildSearchQuery(query: string): SearchQuery | null {
  const normalizedQuery = normalizeSearchText(query);
  if (normalizedQuery.length === 0) {
    return null;
  }
  const patterns = normalizedQuery
    .split(" ")
    .filter(Boolean)
    .map((term) => ({
      expression: createSearchPattern(term),
      prefixExpression: /^\p{L}+$/u.test(term)
        ? new RegExp(`(^|[^\\p{L}\\p{N}])${term}`, "iu")
        : null,
      fuzzyTerm: /^\p{L}{4,}$/u.test(term) ? term : null,
    }));
  return patterns.length > 0
    ? { text: normalizedQuery, expression: createSearchPattern(normalizedQuery), patterns }
    : null;
}

const preparedTexts = new WeakMap<object, SearchText>();

/** Normalize a field once per field object, kept for later calls with its fuzzy index, which is created only when exact and prefix matching fail. */
function prepareSearchText(value: unknown): SearchText {
  const key = typeof value === "object" && value != null ? value : null;
  const prepared = key == null ? undefined : preparedTexts.get(key);
  if (prepared != null) return prepared;
  const text = { values: collectTextValues(value).map(normalizeSearchText).filter(Boolean) };
  if (key != null) preparedTexts.set(key, text);
  return text;
}

function scoreSearchDocument<T>(
  { document, primary, context }: PreparedSearchDocument<T>,
  query: SearchQuery,
): ScoredSearchDocument<T> {
  let score = 0;
  if (primary.values.some((value) => value === query.text)) {
    score += 12;
  }
  if (primary.values.some((value) => query.expression.test(value))) {
    score += 6;
  } else if (context.values.some((value) => query.expression.test(value))) {
    score += 4;
  }
  let matchedTerms = 0;
  for (const pattern of query.patterns) {
    const termScore = Math.max(
      searchTermScore(primary, pattern) * 2,
      searchTermScore(context, pattern) * 0.75,
    );
    if (termScore > 0) {
      matchedTerms += 1;
      score += termScore;
    }
  }
  return {
    document,
    coverage: matchedTerms / query.patterns.length,
    score,
  };
}

function searchTermScore(text: SearchText, pattern: SearchPattern): number {
  const { values } = text;
  if (values.some((value) => pattern.expression.test(value))) {
    return 1;
  }
  const prefix = pattern.prefixExpression;
  if (prefix != null && values.some((value) => prefix.test(value))) {
    return 1;
  }
  const term = pattern.fuzzyTerm;
  if (term == null || values.length === 0) {
    return 0;
  }
  // Search words near their start so description position does not matter and loose suffix matches stay weak.
  text.fuzzyIndex ??= new Fuse(
    values.flatMap((value) => value.match(/[\p{L}\p{N}]+/gu) ?? []),
    { includeScore: true, distance: 10, threshold: 0.3 },
  );
  const [match] = text.fuzzyIndex.search(term, { limit: 1 });
  return match == null ? 0 : (1 - (match.score ?? 1)) * 0.5;
}

function collectTextValues(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(collectTextValues);
  }
  if (value != null && typeof value === "object") {
    return Object.values(value).flatMap(collectTextValues);
  }
  return [];
}

/** Text as the search compares it: lower case, with each run of whitespace one space and none at the ends. */
export function normalizeSearchText(value: string): string {
  return value.toLocaleLowerCase("en").replaceAll(/\s+/g, " ").trim();
}

/**
 * `*` matches any run of characters and a match must start at a word start: "gpt*mini" → /(^|[^\p{L}\p{N}])gpt(?=(.*?mini))\2/iu, which matches what `gpt.*mini` would.
 * Each `*` takes the nearest later occurrence of the text after it inside a lookahead, which the engine never re-enters, because chained `.*` retries every split and a query of many `*` in a shared link would freeze the page.
 */
function createSearchPattern(value: string): RegExp {
  const [first, ...rest] = value.split("*").map(escapeRegExp);
  const source = first + rest.map((part, index) => `(?=(.*?${part}))\\${index + 2}`).join("");
  // Require an ending word boundary only when the query itself ends in a letter or number.
  const endBoundary =
    !value.includes("*") && /[\p{L}\p{N}]$/u.test(value) ? "($|[^\\p{L}\\p{N}])" : "";
  return new RegExp(`(^|[^\\p{L}\\p{N}])${source}${endBoundary}`, "iu");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
