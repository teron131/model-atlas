/** Benchmark contracts are validated once, then projected into configured definitions and portfolio views. */

export type BenchmarkSourceFamily =
  | "artificial_analysis"
  | "epoch"
  | "surge"
  | "vals"
  | "standalone";
type BenchmarkSourceRole = "observation" | "resource" | "imputation" | "validation";
export type BenchmarkSourceAdapter =
  | {
      kind: "benchmark_observation";
      sourceDataKey: string;
      sourceRowsKey: string;
    }
  | {
      kind: "artificial_analysis_resource_page";
      url: string;
      /** The `/api/evaluations/<slug>/models` slug holding this page's records; stated outright because a page URL can carry a subset its slug does not: CritPt's `?critpt-subset=hard` page reads `critpt-v2-hard`, while `critpt-v2` is the full set. */
      evaluationSlug: string;
      /** The evaluation's name in Artificial Analysis's methodology table, without version tokens; its questions times repeats there give the runs that per-task resources divide by. */
      methodologyName: string;
      /** The record field holding the score where it is not `score`. */
      scoreField?: string;
      /** Pin a series combined with another source to that source's suite version. */
      version?: string;
    };

export type EpochRunEligibility = {
  /** Accept only runs in the task's newest version: `minor` keeps the newest major.minor with its patch versions pooled, and `major` keeps the newest major with its minor and patch versions pooled, for publishers that score them comparably. */
  latestTaskVersion?: "minor" | "major";
  /** Accept only runs that publish a standard error, which is how Epoch marks results from after a methodology version it calls incomparable with later ones. */
  requireStandardError?: true;
  originalTaskName?: string;
  excludedModelIds?: readonly string[];
};

export type BenchmarkObservationLoader =
  | {
      kind: "arc_prize";
      sourceUrl: string;
      datasetId: "v2_Semi_Private" | "v3_Semi_Private";
    }
  | { kind: "arena_webdev"; sourceUrl: string }
  | { kind: "artificial_analysis_3d"; sourceUrl: string }
  | { kind: "automation_bench"; sourceUrl: string }
  | { kind: "cais_dashboard"; sourceUrl: string }
  | { kind: "cursorbench"; sourceUrl: string }
  | { kind: "epoch_capabilities_index"; sourceUrl: string }
  | { kind: "epoch_external"; sourceUrl: string }
  | {
      kind: "epoch_runs";
      task: string;
      eligibility?: EpochRunEligibility;
    }
  | { kind: "gdpx"; sourceUrl: string }
  | { kind: "higgsfield"; sourceUrl: string }
  | { kind: "mazebench"; sourceUrl: string }
  | {
      kind: "surge";
      sourceUrl: string;
      view?: "index";
    }
  | { kind: "terminal_bench_science"; sourceUrl: string }
  | {
      kind: "vals";
      sourceUrl: string;
      canonicalTask: string;
      /** Set where the page's cost and latency are not amounts per task, so neither is read. */
      costAndLatencyPerTask?: false;
    }
  | { kind: "vals_rsi"; sourceUrl: string }
  | { kind: "vending_bench"; sourceUrl: string }
  | { kind: "voxelbench"; sourceUrl: string }
  | { kind: "weirdml"; sourceUrl: string; crosswalkSourceUrl: string };
export type BenchmarkSourceRuntime = {
  key: string;
  publicRows: boolean;
};
type BenchmarkSourceInput = {
  group: BenchmarkSourceFamily;
  id: string;
  roles: readonly [BenchmarkSourceRole, ...BenchmarkSourceRole[]];
  evidenceKey?: string;
  adapters?: readonly BenchmarkSourceAdapter[];
  runtime?: BenchmarkSourceRuntime;
};
type BenchmarkSourceFacet = {
  inputs: readonly [BenchmarkSourceInput, ...BenchmarkSourceInput[]];
};
type BenchmarkSourceInputDeclaration = Omit<BenchmarkSourceInput, "adapters"> & {
  adapters?: readonly BenchmarkSourceAdapter[];
};
export type BenchmarkSourceDeclarationFacet = {
  inputs: readonly [BenchmarkSourceInputDeclaration, ...BenchmarkSourceInputDeclaration[]];
};
export type BenchmarkGroup = "baseline" | "frontier";
type BenchmarkMetricFormat = "percent" | "score" | "number" | "currency";
type BenchmarkSortDirection = "ascending" | "descending";
export type BenchmarkCapability = "intelligence" | "agentic";

type BenchmarkAllocation = Readonly<Record<BenchmarkCapability, number>>;

export type BenchmarkResourcePolicy = {
  /** Source classification only; resources must still belong to the named benchmark. */
  source: "artificial_analysis" | "benchmark";
  unit: "per_task" | "total";
  tokenMeasure: "tokens" | "output_tokens";
};

export type BenchmarkSourceTransform =
  | { kind: "identity" }
  | {
      kind: "linear";
      input: readonly [minimum: number, maximum: number];
      output: readonly [minimum: number, maximum: number];
      clamp: boolean;
    };

export type BenchmarkAggregationPolicy = { kind: "direct" } | { kind: "custom" };

type BenchmarkSourceCrosswalkPolicy = { kind: "custom" };

export type BenchmarkProcessingFacet = {
  transform: BenchmarkSourceTransform;
  /** Score by the result's logarithm, for amounts that compound, where equal ratios matter more than equal gaps. Results below the floor count as the floor, because a zero has no logarithm and one near zero would stretch the scale until the other models bunch together. Stored and displayed results stay in their own units; resource comparisons still read those, so a benchmark with a resource policy cannot take one. */
  logFloor?: number;
  /** Frozen labels: apart from validation requiring several sources for `sourceCrosswalk`, nothing branches on `aggregation` or `sourceCrosswalk`, but `benchmarkVersionId` hashes them into persisted timeline version ids, so editing one retires that benchmark's timeline identity and its links. */
  aggregation: BenchmarkAggregationPolicy;
  sourceCrosswalk?: BenchmarkSourceCrosswalkPolicy;
};

export type BenchmarkScoringFacet = {
  group: BenchmarkGroup;
  dimensionLoadings: BenchmarkAllocation;
};

type BenchmarkValueLocation = { kind: "benchmark" } | { kind: "intelligence"; field: string };

export type BenchmarkPersistenceFacet = {
  location: BenchmarkValueLocation;
};

export type BenchmarkColumnFacet = {
  key: string;
  label: string;
  format: BenchmarkMetricFormat;
};

export type BenchmarkPresentationDetail = readonly [label: string, value: string];

export type BenchmarkTaskMetricColumnFacet = {
  key: string;
  metric: string;
  metricSource?: string;
  direction: BenchmarkSortDirection;
  label: string;
  format?: "duration";
  tooltip?: {
    title: string;
    body: string;
    details?: readonly BenchmarkPresentationDetail[];
  };
};

type BenchmarkPresentationFacet = {
  label: string;
  scoringLabel?: string;
  description: string;
  details?: readonly BenchmarkPresentationDetail[];
  order: number;
  column: BenchmarkColumnFacet;
  taskMetricColumns?: readonly BenchmarkTaskMetricColumnFacet[];
};

export type BenchmarkDefinition = {
  version?: string;
  source: BenchmarkSourceFacet;
  processing: BenchmarkProcessingFacet;
  persistence: BenchmarkPersistenceFacet;
  presentation: BenchmarkPresentationFacet;
  scoring?: BenchmarkScoringFacet;
  resources?: BenchmarkResourcePolicy;
};

type BenchmarkDefinitions = Readonly<Record<string, BenchmarkDefinition>>;

type BenchmarkPolicyFacets = Pick<
  BenchmarkDefinition,
  "source" | "processing" | "persistence" | "scoring"
>;

export type BenchmarkPortfolioEntry = BenchmarkScoringFacet & {
  version?: string;
  resourcePolicy?: BenchmarkResourcePolicy;
};

export type BenchmarkPortfolio = Readonly<Record<string, BenchmarkPortfolioEntry>>;

type BenchmarkFactory<TDefinitions extends BenchmarkDefinitions> = {
  definitions: TDefinitions;
  scoredKeys: readonly (keyof TDefinitions & string)[];
  portfolio: BenchmarkPortfolio;
};

const ALLOCATION_SUM_TOLERANCE = 1e-9;

/** Validate definitions and derive every commonly consumed benchmark view. */
export function defineBenchmarks<const TDefinitions extends BenchmarkDefinitions>(
  definitions: TDefinitions,
): BenchmarkFactory<TDefinitions> {
  validateDefinitions(definitions);

  type BenchmarkKey = keyof TDefinitions & string;
  const entries = Object.entries(definitions) as [BenchmarkKey, BenchmarkDefinition][];
  const scoredEntries = entries.filter(
    (entry): entry is [BenchmarkKey, BenchmarkDefinition & { scoring: BenchmarkScoringFacet }] =>
      entry[1].scoring != null,
  );
  const portfolio = Object.fromEntries(
    scoredEntries.map(([key, definition]) => [
      key,
      {
        group: definition.scoring.group,
        ...(definition.version == null ? {} : { version: definition.version }),
        dimensionLoadings: definition.scoring.dimensionLoadings,
        ...(definition.resources == null ? {} : { resourcePolicy: definition.resources }),
      },
    ]),
  ) as BenchmarkPortfolio;
  validateBenchmarkPortfolio(portfolio);
  return {
    definitions,
    scoredKeys: scoredEntries.map(([key]) => key),
    portfolio,
  };
}

export function applyBenchmarkTransform(
  value: number,
  transform: BenchmarkSourceTransform,
): number {
  if (transform.kind === "identity") {
    return value;
  }
  const [inputMinimum, inputMaximum] = transform.input;
  const [outputMinimum, outputMaximum] = transform.output;
  const ratio = (value - inputMinimum) / (inputMaximum - inputMinimum);
  const mapped = outputMinimum + ratio * (outputMaximum - outputMinimum);
  return transform.clamp
    ? Math.max(
        Math.min(outputMinimum, outputMaximum),
        Math.min(Math.max(outputMinimum, outputMaximum), mapped),
      )
    : mapped;
}

/** Where a result sits along its benchmark's scoring scale: the result itself, or its logarithm above `logFloor`. */
export function scalePosition(value: number, logFloor: number | undefined): number {
  return logFloor == null ? value : Math.log(Math.max(value, logFloor));
}

/** The result at a scoring-scale position, in the benchmark's own units. */
export function valueAtScalePosition(position: number, logFloor: number | undefined): number {
  return logFloor == null ? position : Math.exp(position);
}

export function validateBenchmarkPortfolio(portfolio: BenchmarkPortfolio): void {
  for (const [key, entry] of Object.entries(portfolio)) {
    if (entry.group !== "baseline" && entry.group !== "frontier") {
      throw new Error(`Invalid benchmark group for ${key}: ${entry.group}`);
    }
    validateBenchmarkWeight(key, entry);
  }
}

function validateDefinitions(definitions: BenchmarkDefinitions): void {
  validateBenchmarkPolicies(definitions);
  const displayOrders = new Set<number>();
  const columnKeys = new Set<string>();
  const taskMetricColumnKeys = new Set<string>();
  const runtimeKeys = new Set<string>();
  for (const [key, definition] of Object.entries(definitions)) {
    const hasResourceSource = definition.source.inputs.some((input) =>
      input.roles.includes("resource"),
    );
    if (hasResourceSource && definition.resources == null) {
      throw new Error(`Benchmark resource source requires a resource policy for ${key}`);
    }
    if (!hasResourceSource && definition.resources != null) {
      throw new Error(`Benchmark resource policy requires a resource source for ${key}`);
    }
    if (definition.resources != null && definition.scoring == null) {
      throw new Error(`Benchmark resource policy requires scoring policy for ${key}`);
    }
    if (definition.processing.logFloor != null && definition.resources != null) {
      throw new Error(`Benchmark log scale cannot be combined with a resource policy for ${key}`);
    }
    for (const input of definition.source.inputs) {
      if (input.runtime == null) {
        continue;
      }
      if (runtimeKeys.has(input.runtime.key)) {
        throw new Error(`Benchmark source runtime key must be unique: ${input.runtime.key}`);
      }
      runtimeKeys.add(input.runtime.key);
    }
    const { presentation } = definition;
    if (presentation.label.trim().length === 0) {
      throw new Error(`Benchmark label cannot be empty for ${key}`);
    }
    if (presentation.description.trim().length === 0) {
      throw new Error(`Benchmark description cannot be empty for ${key}`);
    }
    if (!Number.isFinite(presentation.order)) {
      throw new Error(`Benchmark display order must be finite for ${key}`);
    }
    if (displayOrders.has(presentation.order)) {
      throw new Error(`Benchmark display order must be unique for ${key}: ${presentation.order}`);
    }
    displayOrders.add(presentation.order);
    if (presentation.column.key.trim().length === 0) {
      throw new Error(`Benchmark column key cannot be empty for ${key}`);
    }
    if (columnKeys.has(presentation.column.key)) {
      throw new Error(`Benchmark column key must be unique for ${key}: ${presentation.column.key}`);
    }
    columnKeys.add(presentation.column.key);
    if (hasEmptyDetail(presentation.details)) {
      throw new Error(`Benchmark presentation details cannot be empty for ${key}`);
    }
    for (const column of presentation.taskMetricColumns ?? []) {
      if (
        column.key.trim().length === 0 ||
        column.metric.trim().length === 0 ||
        column.label.trim().length === 0
      ) {
        throw new Error(`Benchmark task column fields cannot be empty for ${key}`);
      }
      if (taskMetricColumnKeys.has(column.key)) {
        throw new Error(`Benchmark task column key must be unique for ${key}: ${column.key}`);
      }
      taskMetricColumnKeys.add(column.key);
      if (
        column.tooltip != null &&
        (column.tooltip.title.trim().length === 0 || column.tooltip.body.trim().length === 0)
      ) {
        throw new Error(`Benchmark task column tooltip cannot be empty for ${key}: ${column.key}`);
      }
      if (hasEmptyDetail(column.tooltip?.details)) {
        throw new Error(
          `Benchmark task column tooltip details cannot be empty for ${key}: ${column.key}`,
        );
      }
    }
  }
}

function hasEmptyDetail(details: readonly BenchmarkPresentationDetail[] | undefined): boolean {
  return details?.some(([label, value]) => !label.trim() || !value.trim()) ?? false;
}

function validateBenchmarkPolicies(
  definitions: Readonly<Record<string, BenchmarkPolicyFacets>>,
): void {
  for (const [key, definition] of Object.entries(definitions)) {
    validateSources(key, definition.source);
    validateProcessing(key, definition.processing, definition.source);
    validatePersistence(key, definition.persistence);
    if (definition.scoring != null) {
      validateBenchmarkWeight(key, definition.scoring);
    }
  }
}

function validatePersistence(key: string, persistence: BenchmarkPersistenceFacet): void {
  if (
    persistence.location.kind === "intelligence" &&
    persistence.location.field.trim().length === 0
  ) {
    throw new Error(`Benchmark intelligence field cannot be empty for ${key}`);
  }
}

function validateSources(key: string, source: BenchmarkSourceFacet): void {
  const sourceIds = new Set<string>();
  for (const input of source.inputs) {
    if (input.id.trim().length === 0) {
      throw new Error(`Benchmark source id cannot be empty for ${key}`);
    }
    if (input.runtime != null && input.runtime.key.trim().length === 0) {
      throw new Error(`Benchmark source runtime key cannot be empty for ${key}/${input.id}`);
    }
    if (sourceIds.has(input.id)) {
      throw new Error(`Benchmark source ids must be unique for ${key}`);
    }
    sourceIds.add(input.id);
    if (new Set(input.roles).size !== input.roles.length) {
      throw new Error(`Benchmark source roles must be unique for ${key}/${input.id}`);
    }
    if (
      input.roles.includes("imputation") &&
      (input.evidenceKey == null || input.evidenceKey.trim().length === 0)
    ) {
      throw new Error(
        `Benchmark imputation source requires an evidence key for ${key}/${input.id}`,
      );
    }
    validateSourceAdapters(key, input);
  }
  if (!source.inputs.some((input) => input.roles.includes("observation"))) {
    throw new Error(`Benchmark must declare an observation source for ${key}`);
  }
}

function validateSourceAdapters(key: string, input: BenchmarkSourceInput): void {
  const adapterKinds = new Set<string>();
  for (const adapter of input.adapters ?? []) {
    if (adapterKinds.has(adapter.kind)) {
      throw new Error(`Benchmark source adapter kinds must be unique for ${key}/${input.id}`);
    }
    adapterKinds.add(adapter.kind);
    if (
      adapter.kind === "benchmark_observation" &&
      (adapter.sourceDataKey.trim().length === 0 || adapter.sourceRowsKey.trim().length === 0)
    ) {
      throw new Error(
        `Benchmark observation adapter requires source-data and source-rows keys for ${key}/${input.id}`,
      );
    }
    if (adapter.kind === "artificial_analysis_resource_page") {
      if (
        adapter.url.trim().length === 0 ||
        adapter.evaluationSlug.trim().length === 0 ||
        adapter.methodologyName.trim().length === 0
      ) {
        throw new Error(
          `Artificial Analysis resource page requires a URL, evaluation slug, and methodology name for ${key}/${input.id}`,
        );
      }
    }
  }
}

function validateLinearTransform(key: string, transform: BenchmarkSourceTransform): void {
  if (transform.kind !== "linear") {
    return;
  }
  const [inputMinimum, inputMaximum] = transform.input;
  const [outputMinimum, outputMaximum] = transform.output;
  if (
    !Number.isFinite(inputMinimum) ||
    !Number.isFinite(inputMaximum) ||
    !Number.isFinite(outputMinimum) ||
    !Number.isFinite(outputMaximum) ||
    inputMinimum === inputMaximum ||
    outputMinimum === outputMaximum
  ) {
    throw new Error(`Linear benchmark transform must have finite ranges for ${key}`);
  }
}

function validateProcessing(
  key: string,
  processing: BenchmarkProcessingFacet,
  source: BenchmarkSourceFacet,
): void {
  validateLinearTransform(key, processing.transform);
  const { logFloor } = processing;
  if (logFloor != null && !(Number.isFinite(logFloor) && logFloor > 0)) {
    throw new Error(`Benchmark log floor must be positive and finite for ${key}`);
  }
  if (processing.sourceCrosswalk == null) {
    return;
  }
  if (source.inputs.length < 2) {
    throw new Error(`Benchmark source crosswalk requires multiple sources for ${key}`);
  }
}

function validateBenchmarkWeight(
  key: string,
  scoring: Pick<BenchmarkScoringFacet, "dimensionLoadings">,
): void {
  const { intelligence, agentic } = scoring.dimensionLoadings;
  if (
    !Number.isFinite(intelligence) ||
    !Number.isFinite(agentic) ||
    intelligence < 0 ||
    agentic < 0 ||
    Math.abs(intelligence + agentic - 1) > ALLOCATION_SUM_TOLERANCE
  ) {
    throw new Error(`Allocations must be finite, non-negative, and sum to one for ${key}`);
  }
}
