/** Effort curves follow the observed effort sequence even when quality or resource coordinates reverse direction, and the charts keep a model's efforts together whatever ids they were published under. */

import assert from "node:assert/strict";

import { prepareChartData } from "../app/dashboard/graphs/chart-data";
import { starConnectorSegments } from "../app/dashboard/plot/geometry";
import { reasoningVariantGroups } from "../app/dashboard/shared/model-display";
import { minimalModelAtlasModel, minimalModelAtlasPayload } from "./model-atlas-fixtures";

const model = minimalModelAtlasModel({ id: "test/model", name: "Model" });
const anchors = [
  { model: { ...model, reasoning_effort: "high" }, cx: 150, cy: 0, radius: 2 },
  { model: { ...model, reasoning_effort: "low" }, cx: 100, cy: 200, radius: 2 },
  { model: { ...model, reasoning_effort: "medium" }, cx: 50, cy: 100, radius: 2 },
];
const [group] = reasoningVariantGroups(anchors, (anchor) => anchor.model);
assert.deepEqual(
  group?.variants.map((anchor) => anchor.model.reasoning_effort),
  ["low", "medium", "high"],
);
const segments = starConnectorSegments(group!.variants);
assert.equal(segments.length, 2, "Three efforts form an open chain, not a triangle");
assert.ok(segments[0]!.x1 > segments[0]!.x2, "Low-to-medium retains the reversed X direction");
assert.ok(segments[1]!.x1 < segments[1]!.x2, "Medium-to-high then moves forward on X");

// Two efforts of one model, each published under an id of its own, and only the stronger one measured.
const split = [
  {
    ...model,
    id: "test/split",
    name: "Split",
    reasoning_effort: "max",
    scores: { ...model.scores, intelligence_score: 40 },
    benchmarks: { hle: 0.5 },
  },
  {
    ...model,
    id: "test/split-1214",
    name: "Split",
    reasoning_effort: "high",
    scores: { ...model.scores, intelligence_score: 30 },
  },
];
const payload = minimalModelAtlasPayload({ fetchedAt: 0, models: split });
payload.metadata.scoring.selected_benchmark_keys = ["hle"];
const chartsFor = prepareChartData(payload);
assert.equal(
  new Set(chartsFor(split, split).variants.map(({ family }) => family)).size,
  1,
  "Efforts published under different ids are one model's efforts",
);
assert.deepEqual(
  chartsFor(split.slice(1), split.slice(1)).rows[0]?.benchmarks,
  { hle: 50 },
  "A model keeps its results when a filter leaves only an effort published under another id",
);
