/** Verify that per-model scores leave raw index levels out, and that both capabilities weigh assigned, deduplicated index breadth against the common task weight. */

import assert from "node:assert/strict";

import {
  INDEX_POLICIES,
  qualityIndexBreadths,
  residualIndexBreadth,
} from "../src/model-atlas/benchmarks/index-policy";
import {
  BENCHMARK_CATALOG,
  benchmarkKeyNamed,
  benchmarkNameKey,
} from "../src/model-atlas/benchmarks/registry";
import { type ScoringConfig, STAGE_CONFIG } from "../src/model-atlas/config/stage";
import {
  buildQualityScoringContext,
  type QualityScoreParts,
} from "../src/model-atlas/pipeline/scores";
import { scoreAlone } from "./model-atlas-fixtures";

const aaBreadth = INDEX_POLICIES.aa_intelligence_index.representedBenchmarks;
const indexKeys = [
  "aa_intelligence_index",
  "epoch_capabilities_index",
  "surge_intelligence_index",
  "vals_index",
];

function fixture(taskCount: number, indexCount: number, indexWeight = 1) {
  const tasks = Array.from({ length: taskCount }, (_, index) => `task_${index}`);
  const indexes = indexKeys.slice(0, indexCount);
  const keys = [...tasks, ...indexes];
  const config: ScoringConfig = {
    ...STAGE_CONFIG.scoring,
    intelligenceGroupWeights: { frontier: 0.8, baseline: 0.2 },
    qualityCoverageMinimumRetention: 1,
    intelligenceBenchmarkKeys: keys,
    agenticBenchmarkKeys: keys,
    benchmarkPortfolio: Object.fromEntries(
      keys.map((key, index) => [
        key,
        {
          group: indexes.includes(key) || index % 2 === 1 ? "baseline" : "frontier",
          dimensionLoadings: indexes.includes(key)
            ? { intelligence: 0.5 * indexWeight, agentic: 0.5 * indexWeight }
            : { intelligence: 0.5, agentic: 0.5 },
        },
      ]),
    ),
    qualityCoverage: { intelligence: { floor: 0, full: 1 }, agentic: { floor: 0, full: 1 } },
  };
  const context = buildQualityScoringContext(
    [0, 100].map((value) => ({ benchmarks: Object.fromEntries(keys.map((key) => [key, value])) })),
    config,
  );
  const model = (observedTasks = taskCount, taskValue = 60, observedIndexes = indexes) => ({
    benchmarks: Object.fromEntries([
      ...tasks.slice(0, observedTasks).map((key) => [key, taskValue]),
      ...observedIndexes.map((key) => [key, 100]),
    ]),
  });
  const score = (value: ReturnType<typeof model>) => scoreAlone(value, config, context);
  return { tasks, indexes, config, context, model, score };
}

/** The part of a blend its indexes decide, whatever value each index result is read at. */
function indexShare({ taskWeight, indexes }: QualityScoreParts): number {
  const indexWeight = indexes.reduce((sum, { weight }) => sum + weight, 0);
  return indexWeight / (taskWeight + indexWeight);
}

function expectedIndexShare(
  taskCount: number,
  indexKeys: readonly string[],
  indexWeight: number,
  directBenchmarkWeightMultiplier = STAGE_CONFIG.scoring.directBenchmarkWeightMultiplier,
) {
  const indexBreadth = [...qualityIndexBreadths(indexKeys.map((key) => ({ key }))).values()].reduce(
    (sum, breadth) => sum + breadth,
    0,
  );
  return (
    (indexWeight * indexBreadth) /
    (directBenchmarkWeightMultiplier * taskCount + indexWeight * indexBreadth)
  );
}

for (const taskCount of [4, 40]) {
  for (const indexCount of [1, 4]) {
    for (const indexWeight of [0.05, 0.5, 1, 5]) {
      const test = fixture(taskCount, indexCount, indexWeight);
      const { componentScores, scoreParts } = test.score(test.model());
      const expected = expectedIndexShare(taskCount, test.indexes, indexWeight);
      for (const capability of ["intelligence", "agentic"] as const) {
        assert.ok(Math.abs(componentScores[`${capability}_score`]! - 60) < 1e-10);
        assert.ok(Math.abs(indexShare(scoreParts[capability]) - expected) < 1e-10);
      }
    }
  }
}

const multiplierFixture = fixture(4, 1);
// Coverage discounts the entire score at both sides of 50, even when AA supplies index evidence; retention starts at the AA evidence alone and is full at two observed tasks.
const coverageFixture = fixture(19, 1, 0.05);
const aaEvidence = 0.05 * aaBreadth * 0.5;
for (const [observedTasks, multiplier] of [
  [0, 0.85],
  [1, 0.925],
  [2, 1],
] as const) {
  for (const value of [40, 80]) {
    const model = coverageFixture.model(observedTasks, value);
    model.benchmarks.aa_intelligence_index = value;
    const result = scoreAlone(
      model,
      {
        ...coverageFixture.config,
        qualityCoverageMinimumRetention: 0.85,
        qualityRetention: { floor: aaEvidence, full: aaEvidence + 1.5 },
      },
      coverageFixture.context,
    );
    if (observedTasks < 2) {
      assert.equal(result.componentScores.intelligence_score, null);
    } else {
      assert.ok(Math.abs(result.componentScores.intelligence_score! - value * multiplier) < 1e-10);
    }
    assert.ok(
      Math.abs(result.evidenceSupport.intelligence! - (observedTasks * 0.5 + 0.025) / 9.525) <
        1e-10,
    );
  }
}

const directCoverage = fixture(40, 1);
const fullDirectCoverage = scoreAlone(
  directCoverage.model(16, 60, []),
  { ...directCoverage.config, qualityCoverageMinimumRetention: 0.85 },
  directCoverage.context,
);
assert.ok(Math.abs(fullDirectCoverage.componentScores.intelligence_score! - 60) < 1e-10);
assert.ok(fullDirectCoverage.evidenceSupport.intelligence! < 0.6);
const sparseDirectCoverage = scoreAlone(
  directCoverage.model(15, 60, []),
  { ...directCoverage.config, qualityCoverageMinimumRetention: 0.85 },
  directCoverage.context,
);
assert.ok(sparseDirectCoverage.componentScores.intelligence_score! < 60);

const indexCoverage = fixture(40, 4);
const fullIndexCoverage = scoreAlone(
  indexCoverage.model(0, 60),
  { ...indexCoverage.config, qualityCoverageMinimumRetention: 0.85 },
  indexCoverage.context,
);
assert.equal(fullIndexCoverage.componentScores.intelligence_score, null);
assert.ok(fullIndexCoverage.evidenceSupport.intelligence! < 0.1);

for (const multiplier of [1.5, 2]) {
  const { scoreParts } = scoreAlone(
    multiplierFixture.model(),
    { ...multiplierFixture.config, directBenchmarkWeightMultiplier: multiplier },
    multiplierFixture.context,
  );
  const expected = expectedIndexShare(4, ["aa_intelligence_index"], 1, multiplier);
  assert.ok(Math.abs(indexShare(scoreParts.agentic) - expected) < 1e-10);
}

const convergence = fixture(8, 4);
assert.deepEqual(
  convergence.score(convergence.model(2)).scoreParts,
  convergence.score(convergence.model(8)).scoreParts,
  "Holding task performance and index breadth fixed, reporting fewer tasks preserves both capability blends",
);
assert.equal(indexShare(convergence.score(convergence.model(8, 60, [])).scoreParts.agentic), 0);

const partial = convergence.model(3);
const direct = convergence.score(partial);
const imputed = scoreAlone(partial, convergence.config, convergence.context, {
  imputedFactors: new Map(convergence.tasks.slice(3).map((key) => [key, 1])),
});
assert.deepEqual(imputed.scoreParts, direct.scoreParts);
assert.ok(imputed.evidenceSupport.agentic! > direct.evidenceSupport.agentic!);

assert.equal(residualIndexBreadth("epoch_capabilities_index", [], 4), 8.5);
assert.equal(residualIndexBreadth("epoch_capabilities_index", [], 40), 8.5);
assert.equal(residualIndexBreadth("aa_intelligence_index", ["terminal_bench"]), aaBreadth - 1);
const sharedIndexBreadths = qualityIndexBreadths([
  { key: "aa_intelligence_index" },
  { key: "cais_capabilities_index" },
]);
assert.equal(sharedIndexBreadths.get("aa_intelligence_index"), aaBreadth - 0.5);
assert.equal(sharedIndexBreadths.get("cais_capabilities_index"), 6.5);
const directlyObservedSharedIndexBreadths = qualityIndexBreadths(
  [{ key: "aa_intelligence_index" }, { key: "cais_capabilities_index" }],
  ["hle"],
);
assert.equal(directlyObservedSharedIndexBreadths.get("aa_intelligence_index"), aaBreadth - 1);
assert.equal(directlyObservedSharedIndexBreadths.get("cais_capabilities_index"), 6);

const keysByName = new Map<string, string>();
for (const [key, { presentation }] of Object.entries(BENCHMARK_CATALOG)) {
  for (const name of [key, presentation.label]) {
    assert.equal(
      keysByName.get(benchmarkNameKey(name)) ?? key,
      key,
      `${name} names two benchmarks`,
    );
    keysByName.set(benchmarkNameKey(name), key);
  }
}
for (const [name, key] of [
  ["EBR-bench", "ebr_bench"],
  ["Terminal Bench", "terminal_bench"],
  ["WeirdML v3", "weirdml"],
  ["Code2Video", "code2video_aa"],
  ["FrontierMath-Tier-4-v2-Private", "frontiermath_tier_4"],
  ["FrontierMath-Tier-4-2025-07-01-Private", "frontiermath_tier_4"],
  ["FrontierMath-Tiers-1-3-v2-Private", null],
  ["ARC-AGI-2", "arc_agi_2"],
  ["ARC-AGI", null],
  ["GPQA diamond", null],
] as const) {
  assert.equal(benchmarkKeyNamed(name), key, name);
}
const eciBreadth = (benchmarkNames: string[], observed: string[]) =>
  qualityIndexBreadths(
    [
      {
        key: "epoch_capabilities_index",
        namedComponents: benchmarkNames.map(benchmarkKeyNamed),
      },
    ],
    observed,
  ).get("epoch_capabilities_index")!;
const otherBenchmarks = (count: number) =>
  Array.from({ length: count }, (_, index) => `Other benchmark ${index}`);
for (const count of [4, 40]) {
  assert.equal(eciBreadth(otherBenchmarks(count), ["mirrorcode"]), 8.5);
  assert.equal(
    eciBreadth(["MirrorCode", ...otherBenchmarks(count - 1)], ["mirrorcode"]),
    8.5 * (1 - 1 / count),
    "A counted component removes its share of ECI's own benchmarks",
  );
}
assert.equal(eciBreadth(["MirrorCode", "EBR-bench"], []), 8.5);
assert.equal(
  eciBreadth(["WeirdML", "WeirdML v3", ...otherBenchmarks(2)], ["weirdml"]),
  8.5 / 2,
  "Every version of a counted benchmark overlaps",
);
assert.equal(eciBreadth([], ["mirrorcode"]), 8.5);
const eciSharedWithAa = qualityIndexBreadths([
  { key: "aa_intelligence_index" },
  { key: "epoch_capabilities_index", namedComponents: ["frontier_code", null] },
]);
assert.equal(eciSharedWithAa.get("aa_intelligence_index"), aaBreadth - 0.5);
assert.equal(eciSharedWithAa.get("epoch_capabilities_index"), 8.5 * (1 - 0.5 / 2));

const eciKeys = ["mirrorcode", "epoch_capabilities_index"];
const eciConfig: ScoringConfig = {
  ...multiplierFixture.config,
  intelligenceBenchmarkKeys: eciKeys,
  agenticBenchmarkKeys: eciKeys,
  benchmarkPortfolio: {
    mirrorcode: { group: "frontier", dimensionLoadings: { intelligence: 0.5, agentic: 0.5 } },
    epoch_capabilities_index: {
      group: "baseline",
      dimensionLoadings: { intelligence: 0.5, agentic: 0.5 },
    },
  },
};
const eciResult = scoreAlone(
  {
    benchmarks: { mirrorcode: 60, epoch_capabilities_index: 100 },
    scoring_sources: {
      epoch_capabilities_index: { metadata: { benchmarks: ["MirrorCode", "GPQA diamond"] } },
    },
  },
  eciConfig,
  buildQualityScoringContext(
    [0, 100].map((value) => ({
      benchmarks: Object.fromEntries(eciKeys.map((key) => [key, value])),
    })),
    eciConfig,
  ),
);
assert.ok(
  Math.abs(indexShare(eciResult.scoreParts.agentic) - 2.125 / (0.75 + 2.125)) < 1e-10,
  "The assigned ECI result's own benchmarks set its weight",
);

const indexOnly = fixture(0, 4);
const indexOnlyResult = indexOnly.score(indexOnly.model());
assert.equal(indexShare(indexOnlyResult.scoreParts.agentic), 1);
assert.equal(
  indexOnlyResult.componentScores.agentic_score,
  null,
  "Index results have no scale to be read on while no variant has a benchmark mean",
);

const variantFixture = fixture(8, 4);
const unlabelled = variantFixture.model();
assert.deepEqual(
  variantFixture.score({ ...unlabelled, reasoning_effort: "max" } as typeof unlabelled).scoreParts,
  variantFixture.score(unlabelled).scoreParts,
  "Labelling the variant preserves its assigned index evidence in both capabilities",
);
const oneIndex = variantFixture.model(8, 60, ["epoch_capabilities_index"]);
assert.ok(
  Math.abs(
    indexShare(variantFixture.score(oneIndex).scoreParts.agentic) -
      expectedIndexShare(8, ["epoch_capabilities_index"], 1),
  ) < 1e-10,
);
