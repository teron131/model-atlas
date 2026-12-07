/** Aggregate-index policy owns breadth, component overlap, and resource semantics; assignment supplies effort-matched observations. */

import { medianOfFinite } from "../math-utils";
import { asFiniteNumber, asRecord } from "../runtime";
import type { BenchmarkPortfolioEntry, BenchmarkResourcePolicy } from "./factory";

type ObservedIndex = {
  key: string;
  reportedCount?: number | null;
  /** One entry per benchmark the source names behind the result, null where Atlas has no such benchmark. */
  namedComponents?: readonly (string | null)[];
};

type IndexPolicy = {
  representedBenchmarks: number;
  version?: string;
  componentBenchmarkKeys: readonly string[] | null;
  resources: {
    key: string;
    policy: BenchmarkResourcePolicy;
    imputationKinds: readonly string[];
  } | null;
};

/** Artificial Analysis lists its index constituents by evaluation slug; this basket sets the index's represented breadth and the overlap Atlas deducts, null marking a component Atlas does not score. A row listing another basket still scores at this breadth: blanking the index would delist every model it alone admits, and rejecting the rows would freeze every other Artificial Analysis field they carry; the weekly benchmark review compares the stored `intelligence_index_components` with this basket. */
export const ARTIFICIAL_ANALYSIS_INDEX_COMPONENTS = {
  "aa-briefcase": "briefcase",
  "automationbench-aa": "automation_bench",
  "critpt-v2-hard": "critpt",
  "frontiercode-2-0": "frontier_code",
  "gdp-pdf": null,
  "hle-diamond": "hle",
  omniscience: "omniscience_accuracy",
  "terminal-bench-science": "terminal_bench_science",
  "terminalbench-4-1": "terminal_bench",
} as const satisfies Record<string, string | null>;

const REPORTED_BREADTH = {
  aa_intelligence_index: Object.keys(ARTIFICIAL_ANALYSIS_INDEX_COMPONENTS).length,
  cais_capabilities_index: 7,
  surge_intelligence_index: 16,
  vals_index: 8,
} as const;

export const INDEX_REPRESENTED_BENCHMARK_MEDIAN = requiredMedian(Object.values(REPORTED_BREADTH));

/** Admission follows complete fixed portfolios, not ECI's minimum publication threshold. */
export const MINIMUM_REPORTED_INDEX_BREADTH = Math.min(...Object.values(REPORTED_BREADTH));

/** Record exact known constituent keys so direct and cross-index overlap can be counted once. */
export const INDEX_POLICIES = {
  aa_intelligence_index: {
    representedBenchmarks: REPORTED_BREADTH.aa_intelligence_index,
    resources: {
      key: "artificial_analysis",
      policy: {
        source: "artificial_analysis",
        unit: "per_task",
        tokenMeasure: "output_tokens",
      },
      imputationKinds: ["tokens", "output_tokens"],
    },
    componentBenchmarkKeys: Object.values(ARTIFICIAL_ANALYSIS_INDEX_COMPONENTS).filter(
      (key) => key != null,
    ),
  },
  cais_capabilities_index: {
    representedBenchmarks: REPORTED_BREADTH.cais_capabilities_index,
    resources: null,
    componentBenchmarkKeys: [
      "enigmaeval",
      "erqa",
      "hle",
      "intphys2",
      "mindcube",
      "spatialviz",
      "textquests",
    ],
  },
  epoch_capabilities_index: {
    representedBenchmarks: INDEX_REPRESENTED_BENCHMARK_MEDIAN,
    resources: null,
    componentBenchmarkKeys: null,
  },
  surge_intelligence_index: {
    representedBenchmarks: REPORTED_BREADTH.surge_intelligence_index,
    resources: null,
    // The index page lists 16 boards; Antidote, ComplexConstraints, DAYJOB: Accounting, EnterpriseBench: CoreCraft, GDP.pdf, Hemingway-bench, and Newtonometry are the seven Atlas does not score.
    componentBenchmarkKeys: [
      "chartography",
      "dayjob_finance",
      "dayjob_healthcare",
      "dayjob_law",
      "dayjob_tax",
      "gdp_xlsx",
      "handbook_md",
      "riemann_bench",
      "sudo_l7",
    ],
  },
  vals_index: {
    representedBenchmarks: REPORTED_BREADTH.vals_index,
    version: "2.2",
    resources: null,
    componentBenchmarkKeys: null,
  },
} as const satisfies Record<string, IndexPolicy>;

type IndexBenchmarkKey = keyof typeof INDEX_POLICIES;

export const INDEX_BENCHMARK_KEYS = Object.keys(INDEX_POLICIES) as IndexBenchmarkKey[];

export const INDEX_REPRESENTED_BENCHMARK_COUNTS = Object.fromEntries(
  INDEX_BENCHMARK_KEYS.map((key) => [key, INDEX_POLICIES[key].representedBenchmarks]),
) as Record<IndexBenchmarkKey, number>;

export const ARTIFICIAL_ANALYSIS_INDEX_COMPONENT_BENCHMARK_KEYS: ReadonlySet<string> = new Set(
  INDEX_POLICIES.aa_intelligence_index.componentBenchmarkKeys,
);

export const INDEX_SCORING_WEIGHT = {
  group: "baseline",
  dimensionLoadings: { intelligence: 0.5, agentic: 0.5 },
} as const satisfies Omit<BenchmarkPortfolioEntry, "resourcePolicy">;

export const CAIS_INDEX_SCORING_WEIGHT = {
  group: "baseline",
  dimensionLoadings: { intelligence: 0.75, agentic: 0.25 },
} as const satisfies Omit<BenchmarkPortfolioEntry, "resourcePolicy">;

export function isAggregateIndex(key: string): key is IndexBenchmarkKey {
  return Object.hasOwn(INDEX_POLICIES, key);
}

/** Resolve index-only rules without treating ordinary task benchmarks as aggregate evidence. */
export function indexPolicy(key: string): IndexPolicy | null {
  return isAggregateIndex(key) ? INDEX_POLICIES[key] : null;
}

/** Read support from the assigned observation, preserving unknown counts instead of borrowing another model's breadth. */
export function reportedIndexBenchmarkCount(model: unknown, key: string): number | null {
  const count = asFiniteNumber(assignedIndexMetadata(model, key).benchmark_count);
  return count != null && Number.isInteger(count) && count > 0 ? count : null;
}

/** The benchmarks the source names behind the assigned result, empty when it names none. */
export function reportedIndexBenchmarkNames(model: unknown, key: string): string[] {
  const names = assignedIndexMetadata(model, key).benchmarks;
  return Array.isArray(names) ? names.filter((name) => typeof name === "string") : [];
}

/** Count each included component once, without reconstructing index values or inferring missing observations. */
export function residualIndexBreadth(
  key: string,
  includedKeys: readonly string[] = [],
  reportedCount?: number | null,
): number {
  const policy = indexPolicy(key);
  const breadth = representedIndexBreadth(key, reportedCount);
  const componentBenchmarkKeys = policy?.componentBenchmarkKeys ?? [];
  const overlap = new Set(
    includedKeys.filter((candidate) => componentBenchmarkKeys.includes(candidate)),
  ).size;
  return Math.max(0, breadth - overlap);
}

/** Allocate one evidence credit across duplicate known constituents while preserving each index's opaque remainder. */
export function qualityIndexBreadths(
  indexes: readonly ObservedIndex[],
  observedBenchmarkKeys: readonly string[] = [],
): Map<string, number> {
  const directlyObserved = new Set(observedBenchmarkKeys);
  const baskets = indexes.map(indexBasket);
  const componentOwners = new Map<string, number>();
  for (const { components } of baskets) {
    for (const component of new Set(components)) {
      if (!directlyObserved.has(component)) {
        componentOwners.set(component, (componentOwners.get(component) ?? 0) + 1);
      }
    }
  }

  return new Map(
    baskets.map(({ key, breadth, components, componentBreadth }) => {
      const overlap = components.reduce((sum, component) => {
        if (directlyObserved.has(component)) return sum + 1;
        const owners = componentOwners.get(component) ?? 1;
        return sum + (1 - 1 / owners);
      }, 0);
      return [key, Math.max(0, breadth - overlap * componentBreadth)];
    }),
  );
}

/** A component removes one unit of an index whose breadth counts its components. An index whose source names the benchmarks behind each result has a basket that varies by model and a breadth that stands in for it, so each named benchmark removes an equal share and the number named never changes the weight. */
function indexBasket({ key, reportedCount, namedComponents = [] }: ObservedIndex): {
  key: string;
  breadth: number;
  components: readonly string[];
  componentBreadth: number;
} {
  const breadth = representedIndexBreadth(key, reportedCount);
  return namedComponents.length > 0
    ? {
        key,
        breadth,
        components: namedComponents.filter((component) => component != null),
        componentBreadth: breadth / namedComponents.length,
      }
    : {
        key,
        breadth,
        components: indexPolicy(key)?.componentBenchmarkKeys ?? [],
        componentBreadth: 1,
      };
}

function assignedIndexMetadata(model: unknown, key: string) {
  const sources = asRecord(asRecord(model).scoring_sources);
  return asRecord(asRecord(sources[key]).metadata);
}

/** ECI deliberately uses the fixed cross-index median; other indexes may retain version-specific reported breadth. */
function representedIndexBreadth(key: string, reportedCount?: number | null): number {
  const policy = indexPolicy(key);
  if (key === "epoch_capabilities_index") return INDEX_REPRESENTED_BENCHMARK_MEDIAN;
  return reportedCount != null && Number.isInteger(reportedCount) && reportedCount > 0
    ? reportedCount
    : (policy?.representedBenchmarks ?? 1);
}

function requiredMedian(values: readonly number[]): number {
  const median = medianOfFinite(values);
  if (median == null)
    throw new Error("Index benchmark representation counts must contain a finite value");
  return median;
}
