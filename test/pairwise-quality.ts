/** Verify that pairwise quality preserves shared-benchmark margins and exact-variant identities. */

import assert from "node:assert/strict";

import { type ScoringConfig, STAGE_CONFIG } from "../src/model-atlas/config/stage";
import type { ModelAtlasCandidate } from "../src/model-atlas/pipeline/model-types";
import { blendQualityScores, type QualityScoreParts } from "../src/model-atlas/pipeline/scores";
import { fitPairwiseQualityScores } from "../src/model-atlas/pipeline/scores/pairwise-quality";
import { effortQualityKey } from "../src/model-atlas/pipeline/scores/quality-context";
import { minimalModelAtlasModel } from "./model-atlas-fixtures";

const config = {
  ...STAGE_CONFIG.scoring,
  intelligenceBenchmarkKeys: ["left", "right"],
  intelligenceGroupWeights: { frontier: 0.8, baseline: 0.2 },
  benchmarkPortfolio: {
    left: {
      group: "frontier",
      dimensionLoadings: { intelligence: 1, agentic: 0 },
    },
    right: {
      group: "baseline",
      dimensionLoadings: { intelligence: 1, agentic: 0 },
    },
  },
} as const;
const models = [
  { id: "test/a", reasoning_effort: "high", benchmarks: { left: 100, right: 100 } },
  { id: "test/b", reasoning_effort: "high", benchmarks: { left: 60, right: 70 } },
  { id: "test/c", reasoning_effort: "high", benchmarks: { left: 10, right: 20 } },
];
const result = fitPairwiseQualityScores(models, config);
const score = (model: (typeof models)[number]) =>
  result.scoresByVariant.get(effortQualityKey(model, "intelligence"))!;

assert.equal(result.modelCount, 3);
assert.equal(result.benchmarkCount, 2);
assert.equal(result.comparisonCount, 6);
assert.ok(score(models[0]!) > score(models[1]!));
assert.ok(score(models[1]!) > score(models[2]!));

// Unequal raw gaps must remain unequal in the fitted ratings.
const unequal = [100, 99, 0].map((left, index) => ({ id: `gap/${index}`, benchmarks: { left } }));
const margins = fitPairwiseQualityScores(unequal, config);
const rating = (index: number) =>
  margins.ratingsByVariant.get(effortQualityKey(unequal[index]!, "intelligence"))!;
assert.ok(Math.abs((rating(0) - rating(1)) / (rating(1) - rating(2)) - (100 - 99) / 99) < 1e-7);

// A validated crosswalk with one source measured contributes to ordinary and pairwise quality evidence.
const crosswalked = [
  { id: "crosswalk/a", benchmarks: { left: 25 } },
  {
    id: "crosswalk/b",
    benchmarks: { left: 50 },
    scoring_sources: {
      left: {
        canonical_value: 0.5,
        metadata: { fusion_crosswalk_applied: true, source_a_score: 0.5, source_b_score: null },
      },
    },
  },
  { id: "crosswalk/c", benchmarks: { left: 75 } },
];
const crosswalkFit = fitPairwiseQualityScores(crosswalked, config);
assert.equal(crosswalkFit.benchmarkCount, 1);
assert.equal(crosswalkFit.comparisonCount, 3);
assert.equal(crosswalkFit.modelCount, 3);
assert.ok(
  crosswalkFit.ratingsByVariant.get(effortQualityKey(crosswalked[2]!, "intelligence"))! >
    crosswalkFit.ratingsByVariant.get(effortQualityKey(crosswalked[1]!, "intelligence"))!,
);

// Duplicating every measured effort of one base model must not change its comparisons with other models.
const duplicated = [...models, { ...models[0]!, reasoning_effort: "low" }];
const duplicatedFit = fitPairwiseQualityScores(duplicated, config);
for (const model of models) {
  const key = effortQualityKey(model, "intelligence");
  assert.ok(
    Math.abs(duplicatedFit.scoresByVariant.get(key)! - result.scoresByVariant.get(key)!) < 1e-7,
  );
}
const firstKey = effortQualityKey(models[0]!, "intelligence");
for (const model of models.slice(1)) {
  const key = effortQualityKey(model, "intelligence");
  const originalGap = result.ratingsByVariant.get(firstKey)! - result.ratingsByVariant.get(key)!;
  const duplicatedGap =
    duplicatedFit.ratingsByVariant.get(firstKey)! - duplicatedFit.ratingsByVariant.get(key)!;
  assert.ok(Math.abs(originalGap - duplicatedGap) < 1e-5);
}

function candidate(id: string, left: number, right: number): ModelAtlasCandidate {
  return {
    ...minimalModelAtlasModel({ id, name: id }),
    benchmarks: { left, right },
    confidence: { intelligence: 1, agentic: 1, speed: null, value: null },
    component_scores: null,
    scores: null,
  };
}

/** The blended scores of one capability; the other has the same parts for every variant. */
function blendedScores(
  capability: "intelligence" | "agentic",
  models: ModelAtlasCandidate[],
  scoringConfig: ScoringConfig,
  parts: readonly Partial<QualityScoreParts>[],
) {
  const filled = (part: Partial<QualityScoreParts>): QualityScoreParts => ({
    frontier: null,
    baseline: part.frontier ?? null,
    taskWeight: 1,
    indexes: [],
    retention: 1,
    ...part,
  });
  const neutral = filled({ frontier: 50 });
  const variants = models.map((candidate, index) => ({
    candidate,
    scoreParts: { intelligence: neutral, agentic: neutral, [capability]: filled(parts[index]!) },
    evidenceSupport: candidate.confidence,
  }));
  return blendQualityScores(variants, scoringConfig).map(
    (model) => model.component_scores[`${capability}_score`],
  );
}

const abc = [
  candidate("test/a", 100, 100),
  candidate("test/b", 60, 70),
  candidate("test/c", 10, 20),
];
const abcMeans = [90, 40, 80];
for (const retentions of [
  [1, 1, 1],
  [0.85, 0.925, 1],
]) {
  const scores = blendedScores(
    "intelligence",
    abc,
    config,
    abcMeans.map((frontier, index) => ({ frontier, retention: retentions[index]! })),
  );
  for (const [index, expected] of [90, 48, 72].entries()) {
    assert.ok(Math.abs(scores[index]! - expected * retentions[index]!) < 1e-10);
  }
}
assert.deepEqual(
  blendedScores(
    "agentic",
    abc,
    config,
    abcMeans.map((frontier) => ({ frontier })),
  ),
  abcMeans,
  "Agentic takes no shared-benchmark comparison",
);

const unsupported = {
  ...candidate("test/index-only", 0, 0),
  benchmarks: {},
  intelligence: { intelligence_index: 100 },
};
const unsupportedFit = fitPairwiseQualityScores([...abc, unsupported], {
  ...config,
  intelligenceBenchmarkKeys: [...config.intelligenceBenchmarkKeys, "aa_intelligence_index"],
});
assert.equal(unsupportedFit.modelCount, 3);
assert.equal(
  unsupportedFit.scoresByVariant.has(effortQualityKey(unsupported, "intelligence")),
  false,
);

for (const capability of ["intelligence", "agentic"] as const) {
  const scores = (
    models: ModelAtlasCandidate[],
    results: readonly (readonly [frontier: number | null, index: number | null])[],
  ) =>
    blendedScores(
      capability,
      models,
      { ...config, pairwiseIntelligenceWeight: 0 },
      results.map(([frontier, value]) => ({
        frontier,
        indexes: value == null ? [] : [{ key: "epoch_capabilities_index", value, weight: 1 }],
      })),
    );
  assert.deepEqual(
    scores(abc, [
      [90, 100],
      [40, 95],
      [80, 99],
    ]),
    [90, 40, 80],
    `${capability}: an index that orders models like their frontier means adds nothing, however high its own level`,
  );
  assert.deepEqual(
    scores(abc, [
      [90, 95],
      [40, 100],
      [80, 99],
    ]),
    [(90 + 40) / 2, (40 + 90) / 2, 80],
    `${capability}: an index result counts at the frontier mean of the variant holding the same standing`,
  );
  const [measuredEffort, siblingEffort] = scores(
    [
      { ...abc[0]!, reasoning_effort: "max" },
      { ...abc[0]!, reasoning_effort: "xhigh" },
      ...abc.slice(1),
    ],
    [
      [90, 95],
      [85, null],
      [40, 99],
      [80, 100],
    ],
  );
  assert.ok(
    Math.abs(measuredEffort! - siblingEffort! - 5) < 1e-10,
    `${capability}: an index held by one effort shifts the model's other efforts equally, keeping their order`,
  );
  assert.deepEqual(
    scores(
      [...abc, unsupported],
      [
        [90, 100],
        [40, 95],
        [80, 99],
        [null, 99],
      ],
    ),
    [90, 40, 80, capability === "agentic" ? 80 : null],
    `${capability}: only Agentic scores a variant from an index alone, at the frontier mean of that standing`,
  );
}

const frontierOnlyConfig = {
  ...config,
  intelligenceGroupWeights: { frontier: 1, baseline: 0 },
} as const;
const frontierOnlyFit = fitPairwiseQualityScores(models, frontierOnlyConfig);
assert.equal(frontierOnlyFit.benchmarkCount, 1);
const changedBaseline = models.map((model) => ({
  ...model,
  benchmarks: { ...model.benchmarks, right: 100 - model.benchmarks.right },
}));
const changedBaselineFit = fitPairwiseQualityScores(changedBaseline, frontierOnlyConfig);
for (const [index, model] of models.entries()) {
  const original = frontierOnlyFit.ratingsByVariant.get(effortQualityKey(model, "intelligence"));
  const changed = changedBaselineFit.ratingsByVariant.get(
    effortQualityKey(changedBaseline[index]!, "intelligence"),
  );
  assert.equal(original, changed);
}
assert.ok(
  blendedScores(
    "intelligence",
    abc,
    frontierOnlyConfig,
    abcMeans.map((frontier) => ({ frontier, baseline: null })),
  ).every((score) => score != null),
);
