/** Composes Model Atlas benchmark declarations into configured runtime and presentation views. */

import { asFiniteNumber, asRecord } from "../runtime";
import {
  BENCHMARK_COLUMNS,
  BENCHMARK_DISPLAY_ORDER,
  BENCHMARK_EXTENDED_SOURCES,
  BENCHMARK_LABELS,
  BENCHMARK_PERSISTENCE_OVERRIDES,
  BENCHMARK_PROCESSING_OVERRIDES,
  BENCHMARK_RESOURCE_POLICIES,
  BENCHMARK_SCORING_LABELS,
  BENCHMARK_SCORING_WEIGHTS,
  BENCHMARK_STANDARD_SOURCES,
  BENCHMARK_TASK_METRIC_COLUMNS,
  BENCHMARK_TOOLTIPS,
  type BenchmarkKey,
} from "./catalog";
import {
  applyBenchmarkTransform,
  type BenchmarkAggregationPolicy,
  type BenchmarkCapability,
  type BenchmarkDefinition,
  type BenchmarkGroup,
  type BenchmarkPersistenceFacet,
  type BenchmarkPortfolio,
  type BenchmarkPortfolioEntry,
  type BenchmarkProcessingFacet,
  type BenchmarkScoringFacet,
  type BenchmarkSourceAdapter,
  type BenchmarkSourceDeclarationFacet,
  type BenchmarkSourceFamily,
  type BenchmarkSourceRuntime,
  type BenchmarkSourceTransform,
  defineBenchmarks,
  scalePosition,
  valueAtScalePosition,
} from "./factory";

export type { BenchmarkKey } from "./catalog";

const IDENTITY_TRANSFORM = {
  kind: "identity",
} as const satisfies BenchmarkSourceTransform;
const DIRECT_AGGREGATION = {
  kind: "direct",
} as const satisfies BenchmarkAggregationPolicy;
const DEFAULT_BENCHMARK_PERSISTENCE = {
  location: { kind: "benchmark" },
} as const satisfies BenchmarkPersistenceFacet;

function resolveBenchmarkProcessing(
  overrides: Partial<BenchmarkProcessingFacet> = {},
): BenchmarkProcessingFacet {
  return {
    transform: overrides.transform ?? IDENTITY_TRANSFORM,
    aggregation: overrides.aggregation ?? DIRECT_AGGREGATION,
    ...(overrides.sourceCrosswalk == null ? {} : { sourceCrosswalk: overrides.sourceCrosswalk }),
    ...(overrides.logFloor == null ? {} : { logFloor: overrides.logFloor }),
  };
}

export type BenchmarkObservationKey = keyof typeof BENCHMARK_STANDARD_SOURCES;

type StandardBenchmarkSourceFacet<Key extends BenchmarkObservationKey> = {
  inputs: readonly [
    {
      group: (typeof BENCHMARK_STANDARD_SOURCES)[Key]["group"];
      id: (typeof BENCHMARK_STANDARD_SOURCES)[Key]["id"];
      roles: (typeof BENCHMARK_STANDARD_SOURCES)[Key] extends {
        roles: infer Roles extends readonly ["observation", ...("resource" | "validation")[]];
      }
        ? Roles
        : readonly ["observation"];
      adapters: readonly [
        {
          kind: "benchmark_observation";
          sourceDataKey: (typeof BENCHMARK_STANDARD_SOURCES)[Key]["sourceDataKey"];
          sourceRowsKey: (typeof BENCHMARK_STANDARD_SOURCES)[Key]["sourceRowsKey"];
        },
      ];
    },
  ];
};

type DeclaredBenchmarkSources = {
  [Key in BenchmarkKey]: Key extends keyof typeof BENCHMARK_EXTENDED_SOURCES
    ? (typeof BENCHMARK_EXTENDED_SOURCES)[Key]
    : Key extends BenchmarkObservationKey
      ? StandardBenchmarkSourceFacet<Key>
      : never;
};

type ResolvedBenchmarkSourceInput<Input> = Omit<Input, "adapters"> & {
  evidenceKey?: string;
  adapters?: readonly BenchmarkSourceAdapter[];
  runtime?: BenchmarkSourceRuntime;
};

type ResolvedBenchmarkSourceInputs<Inputs extends BenchmarkSourceDeclarationFacet["inputs"]> =
  Inputs extends readonly [
    infer First extends BenchmarkSourceDeclarationFacet["inputs"][number],
    ...infer Rest extends BenchmarkSourceDeclarationFacet["inputs"][number][],
  ]
    ? readonly [
        ResolvedBenchmarkSourceInput<First>,
        ...{
          readonly [Index in keyof Rest]: ResolvedBenchmarkSourceInput<Rest[Index]>;
        },
      ]
    : never;

type ResolvedBenchmarkSourceFacet<Facet extends BenchmarkSourceDeclarationFacet> = {
  inputs: ResolvedBenchmarkSourceInputs<Facet["inputs"]>;
};

type BenchmarkSources = {
  [Key in BenchmarkKey]: ResolvedBenchmarkSourceFacet<DeclaredBenchmarkSources[Key]>;
};

function composeBenchmarkSources(): BenchmarkSources {
  return Object.fromEntries(
    Object.keys(BENCHMARK_SCORING_WEIGHTS).map((key) => {
      const benchmarkKey = key as BenchmarkKey;
      const extended = BENCHMARK_EXTENDED_SOURCES[
        benchmarkKey as keyof typeof BENCHMARK_EXTENDED_SOURCES
      ] as BenchmarkSourceDeclarationFacet | undefined;
      if (extended != null) {
        return [benchmarkKey, extended];
      }

      const source = BENCHMARK_STANDARD_SOURCES[benchmarkKey as BenchmarkObservationKey];
      if (source == null) {
        throw new Error(`Missing benchmark source declaration: ${benchmarkKey}`);
      }
      return [
        benchmarkKey,
        {
          inputs: [
            {
              group: source.group,
              id: source.id,
              roles: "roles" in source ? source.roles : ["observation"],
              adapters: [
                {
                  kind: "benchmark_observation",
                  sourceDataKey: source.sourceDataKey,
                  sourceRowsKey: source.sourceRowsKey,
                },
              ],
            },
          ],
        },
      ];
    }),
  ) as unknown as BenchmarkSources;
}

const BENCHMARK_SOURCES = composeBenchmarkSources();
const BENCHMARK_PROCESSING = Object.fromEntries(
  Object.keys(BENCHMARK_SCORING_WEIGHTS).map((key) => [
    key,
    resolveBenchmarkProcessing(
      BENCHMARK_PROCESSING_OVERRIDES[key as keyof typeof BENCHMARK_PROCESSING_OVERRIDES],
    ),
  ]),
) as Readonly<Record<BenchmarkKey, BenchmarkProcessingFacet>>;
const BENCHMARK_PERSISTENCE = Object.fromEntries(
  Object.keys(BENCHMARK_SCORING_WEIGHTS).map((key) => [
    key,
    BENCHMARK_PERSISTENCE_OVERRIDES[key as keyof typeof BENCHMARK_PERSISTENCE_OVERRIDES] ??
      DEFAULT_BENCHMARK_PERSISTENCE,
  ]),
) as Readonly<Record<BenchmarkKey, BenchmarkPersistenceFacet>>;
const BENCHMARK_ORDER_BY_KEY = Object.fromEntries(
  BENCHMARK_DISPLAY_ORDER.map((key, order) => [key, order]),
) as Readonly<Record<BenchmarkKey, number>>;

type BenchmarkCatalogEntry = BenchmarkDefinition & {
  scoring: BenchmarkScoringFacet;
};

type BenchmarkCatalog = Readonly<{
  [Key in BenchmarkKey]: Omit<BenchmarkCatalogEntry, "source" | "presentation"> & {
    source: BenchmarkSources[Key];
    presentation: {
      label: (typeof BENCHMARK_LABELS)[Key];
      scoringLabel: string;
      description: (typeof BENCHMARK_TOOLTIPS)[Key]["body"];
      details: (typeof BENCHMARK_TOOLTIPS)[Key]["rows"];
      order: number;
      column: (typeof BENCHMARK_COLUMNS)[Key];
      taskMetricColumns: Key extends keyof typeof BENCHMARK_TASK_METRIC_COLUMNS
        ? (typeof BENCHMARK_TASK_METRIC_COLUMNS)[Key]
        : readonly [];
    };
  };
}>;

function composeBenchmarkCatalog(): BenchmarkCatalog {
  return Object.fromEntries(
    Object.entries(BENCHMARK_SCORING_WEIGHTS).map(([key, scoring]) => {
      const tooltip = BENCHMARK_TOOLTIPS[key as BenchmarkKey];
      return [
        key,
        {
          ...("version" in tooltip ? { version: tooltip.version } : {}),
          source: BENCHMARK_SOURCES[key as BenchmarkKey],
          processing: BENCHMARK_PROCESSING[key as BenchmarkKey],
          persistence: BENCHMARK_PERSISTENCE[key as BenchmarkKey],
          scoring,
          presentation: {
            label: BENCHMARK_LABELS[key as BenchmarkKey],
            scoringLabel:
              BENCHMARK_SCORING_LABELS[key as BenchmarkKey] ??
              BENCHMARK_LABELS[key as BenchmarkKey],
            description: tooltip.body,
            details: tooltip.rows,
            order: BENCHMARK_ORDER_BY_KEY[key as BenchmarkKey],
            column: BENCHMARK_COLUMNS[key as BenchmarkKey],
            taskMetricColumns:
              BENCHMARK_TASK_METRIC_COLUMNS[key as keyof typeof BENCHMARK_TASK_METRIC_COLUMNS] ??
              [],
          },
          ...(key in BENCHMARK_RESOURCE_POLICIES
            ? {
                resources:
                  BENCHMARK_RESOURCE_POLICIES[key as keyof typeof BENCHMARK_RESOURCE_POLICIES],
              }
            : {}),
        },
      ];
    }),
  ) as unknown as BenchmarkCatalog;
}

const benchmarkFactory = defineBenchmarks(composeBenchmarkCatalog());

export const BENCHMARK_CATALOG = benchmarkFactory.definitions;
export const BENCHMARK_PORTFOLIO = benchmarkFactory.portfolio as Readonly<
  Record<BenchmarkKey, BenchmarkPortfolioEntry>
>;
export const BENCHMARK_KEYS = benchmarkFactory.scoredKeys as BenchmarkKey[];

type BenchmarkSourceInputUnion = {
  [Key in BenchmarkKey]: BenchmarkSources[Key]["inputs"][number];
}[BenchmarkKey];
type BenchmarkRuntimeBindingUnion = BenchmarkSourceInputUnion extends infer Input
  ? Input extends {
      group: BenchmarkSourceFamily;
      runtime: BenchmarkSourceRuntime;
    }
    ? {
        key: Input["runtime"]["key"];
        publicRows: Input["runtime"]["publicRows"];
        sourceGroup: Input["group"];
      }
    : never
  : never;

export type BenchmarkRuntimeKey = BenchmarkRuntimeBindingUnion["key"];

export const BENCHMARK_RUNTIME_KEYS = Object.values(BENCHMARK_SOURCES).flatMap((source) =>
  source.inputs.flatMap((input) => (input.runtime == null ? [] : [input.runtime.key])),
) as BenchmarkRuntimeKey[];

export type BenchmarkRuntimeKeyFor<Group extends BenchmarkSourceFamily> = Extract<
  BenchmarkRuntimeBindingUnion,
  { sourceGroup: Group }
>["key"];
export type PublicBenchmarkRuntimeKeyFor<Group extends BenchmarkSourceFamily> = Extract<
  BenchmarkRuntimeBindingUnion,
  { sourceGroup: Group; publicRows: true }
>["key"];

export const BENCHMARK_OBSERVATION_KEYS = Object.keys(
  BENCHMARK_STANDARD_SOURCES,
) as BenchmarkObservationKey[];
export const BENCHMARK_OBSERVATION_RAW_TABLE = "benchmark_observation_raw_rows" as const;
export const BENCHMARK_OBSERVATION_BINDINGS = BENCHMARK_OBSERVATION_KEYS.map((key) => {
  const source = BENCHMARK_STANDARD_SOURCES[key];
  return {
    benchmark: key,
    loader: source.loader,
    rawTable: BENCHMARK_OBSERVATION_RAW_TABLE,
    sourceDataKey: source.sourceDataKey,
    sourceRowsKey: source.sourceRowsKey,
  };
});
export type BenchmarkObservationBinding = (typeof BENCHMARK_OBSERVATION_BINDINGS)[number];
export type BenchmarkObservationDataKey = BenchmarkObservationBinding["sourceDataKey"];
export type BenchmarkObservationRowsKey = BenchmarkObservationBinding["sourceRowsKey"];
export type BenchmarkResourceKey = keyof typeof BENCHMARK_RESOURCE_POLICIES;

export const ARTIFICIAL_ANALYSIS_RESOURCE_PAGE_ADAPTERS = BENCHMARK_KEYS.flatMap((key) =>
  BENCHMARK_CATALOG[key].source.inputs.flatMap((input) =>
    (input.adapters ?? []).flatMap((adapter) =>
      adapter.kind === "artificial_analysis_resource_page"
        ? [{ benchmarkKey: key, ...adapter }]
        : [],
    ),
  ),
);
export const MODEL_ATLAS_BENCHMARK_KEYS = BENCHMARK_KEYS.filter(
  (key) => BENCHMARK_CATALOG[key].persistence.location.kind === "benchmark",
);

export const benchmarkValueLocation = (key: string) =>
  BENCHMARK_CATALOG[key as BenchmarkKey]?.persistence.location ?? null;

export type BenchmarkMetricModel = {
  benchmarks?: unknown;
  intelligence?: unknown;
  scoring_sources?: unknown;
};

/** Read a benchmark's finite value from where its catalog persistence stores it, falling back to `benchmarks[key]`; a key outside the catalog is tried under `intelligence` first. */
export function benchmarkValue(model: BenchmarkMetricModel, key: string): number | null {
  const location = benchmarkValueLocation(key);
  if (location?.kind === "intelligence") {
    return (
      asFiniteNumber(asRecord(model.intelligence)[location.field]) ??
      asFiniteNumber(asRecord(model.benchmarks)[key]) ??
      null
    );
  }
  if (location == null) {
    return (
      asFiniteNumber(asRecord(model.intelligence)[key]) ??
      asFiniteNumber(asRecord(model.benchmarks)[key]) ??
      null
    );
  }
  return asFiniteNumber(asRecord(model.benchmarks)[key]) ?? null;
}

/** A result's position along its benchmark's scoring scale, the coordinate every observed range is measured in; a key outside the catalog scores on its reported values. */
export function benchmarkScalePosition(key: string, value: number): number {
  return scalePosition(value, BENCHMARK_CATALOG[key as BenchmarkKey]?.processing.logFloor);
}

export function benchmarkValueAtScalePosition(key: string, position: number): number {
  return valueAtScalePosition(
    position,
    BENCHMARK_CATALOG[key as BenchmarkKey]?.processing.logFloor,
  );
}

/** The model's own result as a scoring-scale position. */
export function benchmarkResultPosition(model: BenchmarkMetricModel, key: string): number | null {
  const value = benchmarkValue(model, key);
  return value == null ? null : benchmarkScalePosition(key, value);
}

/** A benchmark's name without case, separators, and the endings that mark a version, a date, a private set, or Artificial Analysis's run: "FrontierMath-Tier-4-v2-Private" → "frontiermathtier4", "GDPval-AA" → "gdpval". A plain final number stays part of the name: "ARC-AGI-2" → "arcagi2". */
export function benchmarkNameKey(name: string): string {
  return name
    .replace(/(?:[\s_-]+(?:v\d+(?:\.\d+)*|\d+\.\d+|\d{4}-\d{2}-\d{2}|private|aa))+$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const BENCHMARK_KEYS_BY_NAME = new Map(
  Object.entries(BENCHMARK_CATALOG).flatMap(([key, { presentation }]) =>
    [key, presentation.label].map((name) => [benchmarkNameKey(name), key] as const),
  ),
);

/** The benchmark another source's name refers to, whichever version that source runs. */
export function benchmarkKeyNamed(name: string): string | null {
  return BENCHMARK_KEYS_BY_NAME.get(benchmarkNameKey(name)) ?? null;
}

export function transformBenchmarkSourceValue(key: BenchmarkKey, value: number): number {
  return applyBenchmarkTransform(value, BENCHMARK_CATALOG[key].processing.transform);
}

export const benchmarkPortfolioEntry = (key: string) =>
  BENCHMARK_PORTFOLIO[key as BenchmarkKey] ?? null;
export const benchmarkResourcePolicy = (key: string) =>
  benchmarkPortfolioEntry(key)?.resourcePolicy ?? null;
const benchmarkKeysInGroup = (group: BenchmarkGroup) =>
  BENCHMARK_KEYS.filter((key) => BENCHMARK_PORTFOLIO[key].group === group);

/** A benchmark's allocation to `capability`; a benchmark outside the portfolio weighs zero. */
export const benchmarkAllocation = (
  key: string,
  capability: BenchmarkCapability,
  portfolio: BenchmarkPortfolio = BENCHMARK_PORTFOLIO,
) => {
  const entry = portfolio[key];
  return entry == null ? 0 : entry.dimensionLoadings[capability];
};
const selectedBenchmarksForCapability = (capability: BenchmarkCapability) =>
  BENCHMARK_KEYS.filter((key) => benchmarkAllocation(key, capability) > 0);

export const BASELINE_BENCHMARKS = benchmarkKeysInGroup("baseline");
export const FRONTIER_BENCHMARKS = benchmarkKeysInGroup("frontier");
export const SELECTED_INTELLIGENCE_BENCHMARKS = selectedBenchmarksForCapability("intelligence");
export const SELECTED_AGENTIC_BENCHMARKS = selectedBenchmarksForCapability("agentic");
