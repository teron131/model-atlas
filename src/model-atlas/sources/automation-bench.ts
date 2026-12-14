/**
 * AutomationBench pass^5 results from Zapier's official leaderboard module, newest version only.
 *
 * Page source: https://zapier.com/benchmarks
 */

import type {
  BenchmarkObservationPayload,
  BenchmarkObservationRow,
} from "../benchmarks/observation";
import { parseModelEffort } from "../identity/normalization";
import { nowEpochSeconds } from "../runtime";
import { htmlAttribute, percentToUnitScore } from "./parsing";
import { fetchSource, fetchSourceText } from "./request-scheduler";
import { pooledVersion } from "./snapshots/policy";

// The share of tasks a model solves on all five of its runs, Zapier's headline metric since 1.5.
const METRIC = "pass^5";

// One row of a versioned leaderboard array, capturing rank, name, pass^5, and cost label from [rank, name, pass@1, pass^5, pass@5, cost, Mastery, tool calls]: [4,`GPT-6.3 Astra (XHigh)`,`61.00%`,`45%`,`76%`,`$0.89`,`23.70%`,88] → `4`, `GPT-6.3 Astra (XHigh)`, `45`, `$0.89`.
const LEADERBOARD_ROW_PATTERN =
  /\[(\d+),`([^`]*)`,`[0-9.]+%`,`([0-9]+(?:\.[0-9]+)?)%`,`[0-9.]+%`,`(\$[0-9]+(?:\.[0-9]+)?[^`]*)`,`[^`]*`,[0-9.]+\]/g;

// A version the module assigns ahead of that version's declarations, its rows array among them: ze=`1.5.3`,W=100,G=5,…,Ve=[[ → `1.5.3`.
const VERSION_PATTERN = /\b\w+=`(\d+)\.(\d+)\.(\d+)`/g;

/** Fetch current official Zapier results without treating partial-credit or fallback systems as model scores. */
export async function getAutomationBenchStats(
  sourceUrl: string,
): Promise<BenchmarkObservationPayload> {
  const pageHtml = await fetchSourceText(sourceUrl);
  const moduleSource = await fetchLeaderboardModule(pageHtml);
  if (moduleSource == null) return { fetched_at_epoch_seconds: null, data: [] };
  const data = processAutomationBenchModule(moduleSource, sourceUrl);
  return {
    fetched_at_epoch_seconds: data.length > 0 ? nowEpochSeconds() : null,
    data,
  };
}

/** Parse the newest version's leaderboard array, its patch releases pooled under major.minor as Zapier names them, and exclude rows that combine multiple models; older versions run other tasks and are never mixed in. */
export function processAutomationBenchModule(
  moduleSource: string,
  sourceUrl: string,
): BenchmarkObservationRow[] {
  const sections = [...moduleSource.matchAll(VERSION_PATTERN)].map((match, index, all) => ({
    release: match.slice(1, 4).map(Number),
    version: pooledVersion(`${match[1]}.${match[2]}.${match[3]}`, "minor")?.label ?? null,
    rows: [
      ...moduleSource.slice(match.index, all[index + 1]?.index).matchAll(LEADERBOARD_ROW_PATTERN),
    ],
  }));
  const newest = sections
    .filter((section) => section.rows.length > 0)
    .reduce<(typeof sections)[number] | null>(
      (best, section) =>
        best == null || compareReleases(section.release, best.release) > 0 ? section : best,
      null,
    );
  if (newest == null) return [];
  const rows: BenchmarkObservationRow[] = [];
  for (const match of newest.rows) {
    const rank = Number(match[1]);
    // Names carry trailing footnote markers, such as § on preliminary results, that are not part of the model name.
    const model = match[2]?.trim().replace(/[*†‡§]+$/, "") ?? "";
    const canonicalValue = percentToUnitScore(match[3]);
    const costLabel = match[4] ?? "";
    const { cost, annotation } = parseCostLabel(costLabel);
    if (
      !Number.isInteger(rank) ||
      rank <= 0 ||
      model.length === 0 ||
      canonicalValue == null ||
      /\bwith\b.+\bfallback\b/i.test(model)
    ) {
      continue;
    }
    const parsed = parseModelEffort(model);
    rows.push({
      benchmark_key: "automation_bench",
      source_url: sourceUrl,
      model_id: null,
      model,
      base_model: parsed.baseModel,
      reasoning_effort: parsed.reasoningEffort,
      model_creator: null,
      rank,
      canonical_value: canonicalValue,
      ...(cost == null ? {} : { cost }),
      observed_at: null,
      metadata: {
        metric: METRIC,
        ...(newest.version == null ? {} : { benchmark_version: newest.version }),
        ...(annotation == null ? {} : { cost_annotation: annotation }),
      },
    });
  }
  return rows;
}

/** Cached AutomationBench rows must carry the metric the parser reads. */
export function automationBenchCacheMatches(rows: readonly BenchmarkObservationRow[]): boolean {
  return rows.every((row) => row.metadata.metric === METRIC);
}

async function fetchLeaderboardModule(pageHtml: string): Promise<string | null> {
  const modules = await Promise.all(
    modulePreloadUrls(pageHtml).map((url) =>
      fetchSource(url, {}, async (response) => (response.ok ? response.text() : "")).catch(
        () => "",
      ),
    ),
  );
  return modules.find((source) => source.search(LEADERBOARD_ROW_PATTERN) >= 0) ?? null;
}

/** Framer's own runtime chunks never hold the leaderboard, so they are not fetched: `…/sites/abc/react.B1x9.mjs` is skipped, `…/sites/abc/Leaderboard.Xy12.mjs` kept. */
function modulePreloadUrls(pageHtml: string): string[] {
  return [...pageHtml.matchAll(/<link\b[^>]*>/gi)]
    .flatMap((tag) => {
      const html = tag[0];
      if (htmlAttribute(html, "rel") !== "modulepreload") return [];
      const href = htmlAttribute(html, "href");
      return href?.startsWith("https://framerusercontent.com/sites/") ? [href] : [];
    })
    .filter(
      (url) =>
        !/(?:script_main|react|motion|framer|shared|rolldown-runtime)\.[^/]+\.mjs$/.test(url),
    );
}

/** Splits a dollar amount from the note after it: `$1.23 est.` → cost `1.23`, annotation `est.`. */
function parseCostLabel(value: string): { cost: number | null; annotation: string | null } {
  const match = value.match(/^\$([0-9]+(?:\.[0-9]+)?)(.*)$/);
  const cost = Number(match?.[1]);
  const annotation = match?.[2]?.trim() ?? "";
  return {
    cost: Number.isFinite(cost) && cost >= 0 ? cost : null,
    annotation: annotation.length > 0 ? annotation : null,
  };
}

function compareReleases(left: readonly number[], right: readonly number[]): number {
  const index = left.findIndex((part, position) => part !== right[position]);
  return index < 0 ? 0 : (left[index] ?? 0) - (right[index] ?? 0);
}
