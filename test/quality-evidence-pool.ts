/** Verify that per-model Intelligence leaves raw index levels out while Agentic blends assigned, deduplicated index breadth against the common task weight. */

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
import { buildQualityScoringContext } from "../src/model-atlas/pipeline/scores/quality-context";
import { buildComponentScoreResult } from "../src/model-atlas/pipeline/scores/score-builders";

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
  const score = (value: ReturnType<typeof model>) =>
    buildComponentScoreResult(value, config, context);
  return { tasks, indexes, config, context, model, score };
}

function expectedScore(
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
    (directBenchmarkWeightMultiplier * taskCount * 60 + indexWeight * indexBreadth * 100) /
    (directBenchmarkWeightMultiplier * taskCount + indexWeight * indexBreadth)
  );
}

for (const taskCount of [4, 40]) {
  for (const indexCount of [1, 4]) {
    for (const indexWeight of [0.05, 0.5, 1, 5]) {
      const test = fixture(taskCount, indexCount, indexWeight);
      const score = test.score(test.model()).componentScores!;
      const expected = expectedScore(taskCount, test.indexes, indexWeight);
      assert.ok(Math.abs(score.intelligence_score! - 60) < 1e-10);
      assert.ok(Math.abs(score.agentic_score! - expected) < 1e-10);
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
    const result = buildComponentScoreResult(
      model,
      {
        ...coverageFixture.config,
        qualityCoverageMinimumRetention: 0.85,
        qualityRetention: { floor: aaEvidence, full: aaEvidence + 1.5 },
      },
      coverageFixture.context,
    );
    if (observedTasks < 2) {
      assert.equal(result.componentScores!.intelligence_score, null);
    } else {
      assert.ok(Math.abs(result.componentScores!.intelligence_score! - value * multiplier) < 1e-10);
    }
    assert.ok(
      Math.abs(result.evidenceSupport.intelligence! - (observedTasks * 0.5 + 0.025) / 9.525) <
        1e-10,
    );
  }
}

const directCoverage = fixture(40, 1);
const fullDirectCoverage = buildComponentScoreResult(
  directCoverage.model(16, 60, []),
  { ...directCoverage.config, qualityCoverageMinimumRetention: 0.85 },
  directCoverage.context,
);
assert.ok(Math.abs(fullDirectCoverage.componentScores!.intelligence_score! - 60) < 1e-10);
assert.ok(fullDirectCoverage.evidenceSupport.intelligence! < 0.6);
const sparseDirectCoverage = buildComponentScoreResult(
  directCoverage.model(15, 60, []),
  { ...directCoverage.config, qualityCoverageMinimumRetention: 0.85 },
  directCoverage.context,
);
assert.ok(sparseDirectCoverage.componentScores!.intelligence_score! < 60);

const indexCoverage = fixture(40, 4);
const fullIndexCoverage = buildComponentScoreResult(
  indexCoverage.model(0, 60),
  { ...indexCoverage.config, qualityCoverageMinimumRetention: 0.85 },
  indexCoverage.context,
);
assert.equal(fullIndexCoverage.componentScores!.intelligence_score, null);
assert.ok(fullIndexCoverage.evidenceSupport.intelligence! < 0.1);

for (const multiplier of [1.5, 2]) {
  const score = buildComponentScoreResult(
    multiplierFixture.model(),
    { ...multiplierFixture.config, directBenchmarkWeightMultiplier: multiplier },
    multiplierFixture.context,
  ).componentScores!.agentic_score!;
  assert.ok(
    Math.abs(score - (multiplier * 4 * 60 + aaBreadth * 100) / (multiplier * 4 + aaBreadth)) <
      1e-10,
  );
}

const convergence = fixture(8, 4);
assert.deepEqual(
  convergence.score(convergence.model(2)).componentScores,
  convergence.score(convergence.model(8)).componentScores,
  "Holding task performance and index breadth fixed, reporting fewer tasks preserves both capability blends",
);
assert.ok(
  Math.abs(convergence.score(convergence.model(8, 60, [])).componentScores!.agentic_score! - 60) <
    1e-10,
);

const partial = convergence.model(3);
const direct = convergence.score(partial);
const imputed = buildComponentScoreResult(
  partial,
  convergence.config,
  convergence.context,
  new Map(convergence.tasks.slice(3).map((key) => [key, 1])),
);
assert.equal(imputed.componentScores!.agentic_score, direct.componentScores!.agentic_score);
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
  ["GDPval", "gdpval_normalized"],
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
const eciResult = buildComponentScoreResult(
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
  Math.abs(eciResult.componentScores!.agentic_score! - (0.75 * 60 + 2.125 * 100) / (0.75 + 2.125)) <
    1e-10,
  "The assigned ECI result's own benchmarks set its weight",
);

const indexOnly = fixture(0, 4);
assert.equal(indexOnly.score(indexOnly.model()).componentScores!.agentic_score, 100);
assert.equal(indexOnly.score(indexOnly.model(0, 60, [])).componentScores, null);

const variantFixture = fixture(8, 4);
const labelled = { ...variantFixture.model(), reasoning_effort: "max" };
labelled.benchmarks.epoch_capabilities_index = 0;
labelled.benchmarks.vals_index = 0;
labelled.benchmarks.surge_intelligence_index = 0;
const sameTasks = {
  ...labelled,
  reasoning_effort: "xhigh",
  benchmarks: {
    ...labelled.benchmarks,
    epoch_capabilities_index: 100,
    vals_index: 100,
    surge_intelligence_index: 100,
  },
};
assert.ok(
  variantFixture.score(labelled).componentScores!.agentic_score! <
    variantFixture.score(sameTasks).componentScores!.agentic_score!,
);
const unlabelled = { ...labelled, reasoning_effort: null };
assert.deepEqual(
  variantFixture.score(unlabelled).componentScores,
  variantFixture.score(labelled).componentScores,
  "Labelling the variant preserves its assigned index evidence in both capabilities",
);
const noEffortIndex = {
  ...variantFixture.model(8, 60, ["epoch_capabilities_index"]),
  reasoning_effort: "high",
};
assert.ok(
  Math.abs(
    variantFixture.score(noEffortIndex).componentScores!.agentic_score! -
      expectedScore(8, ["epoch_capabilities_index"], 1),
  ) < 1e-10,
);
