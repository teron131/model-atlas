/**
 * CursorBench scores, cost per task, and output tokens per task from Cursor's leaderboard.
 *
 * Page source: https://cursor.com/cursorbench
 */

import type {
  BenchmarkObservationPayload,
  BenchmarkObservationRow,
} from "../benchmarks/observation";
import { withClaudeFamily } from "../identity/claude";
import { canonicalReasoningEffort, modelEffortLabel } from "../identity/normalization";
import { asFiniteNumber, nowEpochSeconds } from "../runtime";
import { percentToUnitScore, stripHtmlTags } from "./parsing";
import { fetchSourceText } from "./request-scheduler";

/** The leaderboard's columns after its unlabelled rank column, by the label each header ends with; narrow screens show only the label's first word, which precedes it in the same cell. */
const COLUMNS = ["Model", "Score", "Cost / task", "Tokens / task"] as const;

// The effort Cursor appends to a model's name: `Gemini 4 Neon Extra High` → `Gemini 4 Neon`, `Extra High`.
const MODEL_EFFORT_PATTERN = /^(.+?)\s+(None|Minimal|Low|Medium|High|Extra High|Max)$/;

// The version in the page heading: `CursorBench 4.1` → `4.1`.
const VERSION_PATTERN = /CursorBench (\d+(?:\.\d+)+)/;

export async function getCursorBenchStats(sourceUrl: string): Promise<BenchmarkObservationPayload> {
  const data = processCursorBenchPage(await fetchSourceText(sourceUrl), sourceUrl);
  return {
    fetched_at_epoch_seconds: data.length > 0 ? nowEpochSeconds() : null,
    data,
  };
}

/** Read the leaderboard table; a page whose table no longer has these columns yields no rows, so the cached rows stay until the change is reviewed. */
export function processCursorBenchPage(
  pageHtml: string,
  sourceUrl: string,
): BenchmarkObservationRow[] {
  const version = pageHtml.match(VERSION_PATTERN)?.[1] ?? null;
  const body = [...pageHtml.matchAll(/<table\b[\s\S]*?<\/table>/gi)]
    .map(([table]) => table)
    .find((table) => {
      const headers = cellTexts(table.match(/<thead\b[\s\S]*?<\/thead>/i)?.[0] ?? "", "th");
      return COLUMNS.every((label, index) => headers[index + 1]?.endsWith(label));
    })
    ?.match(/<tbody\b[\s\S]*?<\/tbody>/i)?.[0];
  if (body == null) return [];

  return [...body.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].flatMap(([tr]) => {
    const [rankText, name, scoreText, costText, tokensText] = cellTexts(tr, "td");
    const rank = asFiniteNumber(rankText);
    const score = percentToUnitScore(scoreText?.replace(/\s*%$/, ""));
    const cost = asFiniteNumber(costText?.replace(/^\$\s*/, ""));
    // The page's tokens exclude input: priced entirely as output, they still fall well short of the cost per task it reports.
    const outputTokens = asFiniteNumber(tokensText?.replace(/,/g, ""));
    if (name == null || rank == null || score == null) return [];
    const effortMatch = name.match(MODEL_EFFORT_PATTERN);
    const baseModel = withClaudeFamily(effortMatch?.[1] ?? name);
    const reasoningEffort = canonicalReasoningEffort(effortMatch?.[2]);
    return [
      {
        benchmark_key: "cursorbench",
        source_url: sourceUrl,
        model_id: null,
        model: modelEffortLabel(baseModel, reasoningEffort),
        base_model: baseModel,
        reasoning_effort: reasoningEffort,
        model_creator: null,
        rank,
        canonical_value: score,
        cost,
        observed_at: null,
        metadata: {
          ...(version == null ? {} : { benchmark_version: version }),
          ...(outputTokens == null ? {} : { output_tokens_per_task: outputTokens }),
        },
      },
    ];
  });
}

function cellTexts(html: string, tag: "td" | "th"): string[] {
  return [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "gi"))].map(
    (match) => stripHtmlTags(match[1] ?? ""),
  );
}
