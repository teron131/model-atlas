/**
 * Vending-Bench results from Andon Labs: each model's mean final business value in US dollars across its complete simulated-year runs.
 *
 * Page source: https://andonlabs.com/evals/vending-bench-3
 * Run source: the page's SvelteKit route module, because the page's own table lists only the top ten until a reader expands it.
 */

import { deviation, mean } from "d3-array";

import type {
  BenchmarkObservationPayload,
  BenchmarkObservationRow,
} from "../benchmarks/observation";
import { canonicalReasoningEffort, modelEffortLabel } from "../identity/normalization";
import { asFiniteNumber, asNonEmptyString, asRecord, nowEpochSeconds } from "../runtime";
import { fetchSourceText } from "./request-scheduler";

/** Route modules the page preloads: `<link href="/_app/immutable/nodes/3.Bx9_a.js">` → /_app/immutable/nodes/3.Bx9_a.js. */
const ROUTE_MODULE_PATTERN = /\/_app\/immutable\/nodes\/[^"'<>\s]+\.js/g;

/** The per-run records, a JSON array inside a template literal: JSON.parse(`[{"name":"A","runs":[]}]`) → [{"name":"A","runs":[]}]. */
const RUNS_PATTERN = /JSON\.parse\(`(\[\{"name":(?:\\[\s\S]|[^`\\])*)`\)/;

/** One entry of the module's model-to-effort map: "GPT-6.3 Astra":`max` → GPT-6.3 Astra, max. */
const EFFORT_PATTERN = /"([^"]+)":`([a-z]+)`/g;

export async function getVendingBenchStats(
  sourceUrl: string,
): Promise<BenchmarkObservationPayload> {
  const pageHtml = await fetchSourceText(sourceUrl);
  const moduleUrls = new Set(
    [...pageHtml.matchAll(ROUTE_MODULE_PATTERN)].map((match) => new URL(match[0], sourceUrl).href),
  );
  const modules = await Promise.all([...moduleUrls].map((url) => fetchSourceText(url)));
  const data = modules.flatMap((source) => processVendingBenchModule(source, pageHtml, sourceUrl));
  return { fetched_at_epoch_seconds: data.length > 0 ? nowEpochSeconds() : null, data };
}

/** Score each model by the mean of its runs' last daily business values, as the page's leaderboard does; a module without run records yields no rows. */
export function processVendingBenchModule(
  moduleSource: string,
  pageHtml: string,
  sourceUrl: string,
): BenchmarkObservationRow[] {
  const template = RUNS_PATTERN.exec(moduleSource)?.[1];
  if (template == null) return [];
  const models: unknown = JSON.parse(template.replace(/\\([\\`$])/g, "$1"));
  if (!Array.isArray(models)) return [];
  const efforts = new Map(
    [...moduleSource.matchAll(EFFORT_PATTERN)].map((match) => [match[1]!, match[2]!]),
  );
  // `<title>Vending-Bench 3 | Andon Labs</title>` → 3.
  const version = /<title>Vending-Bench (\d+(?:\.\d+)*)/.exec(pageHtml)?.[1];
  return models
    .flatMap((value) => {
      const { name, lab, runs } = asRecord(value);
      const model = asNonEmptyString(name);
      const finalValues = Array.isArray(runs) ? runs.map(finalBusinessValue) : [];
      if (
        model == null ||
        finalValues.length === 0 ||
        !finalValues.every((final): final is number => final != null)
      )
        return [];
      const spread = deviation(finalValues);
      return [
        {
          model,
          creator: asNonEmptyString(lab),
          score: mean(finalValues)!,
          standardError: spread == null ? null : spread / Math.sqrt(finalValues.length),
        },
      ];
    })
    .sort((left, right) => right.score - left.score)
    .map(({ model, creator, score, standardError }, index) => {
      const effort = efforts.get(model);
      // "default" names no level, which Atlas reads from an unlabelled row.
      const reasoningEffort = effort === "default" ? null : canonicalReasoningEffort(effort);
      return {
        benchmark_key: "vending_bench",
        source_url: sourceUrl,
        model_id: null,
        model: modelEffortLabel(model, reasoningEffort),
        base_model: model,
        reasoning_effort: reasoningEffort,
        model_creator: creator,
        rank: index + 1,
        canonical_value: score,
        observed_at: null,
        metadata: {
          ...(version == null ? {} : { benchmark_version: version }),
          ...(standardError == null ? {} : { score_standard_error: standardError }),
        },
      };
    });
}

function finalBusinessValue(run: unknown): number | null {
  const { dailyValues } = asRecord(run);
  return Array.isArray(dailyValues) ? asFiniteNumber(dailyValues.at(-1)) : null;
}
