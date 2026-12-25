/** Verify model search boundaries, wildcard alternatives, and relevance before global provider and cost filters, and the rank limit over what those filters admit. */

import assert from "node:assert/strict";

import {
  filterByGlobalModelFilters,
  type GlobalModelFilters,
} from "../app/dashboard/shared/model-filters";
import { filterSearchDocuments, hasSearchQuery } from "../app/dashboard/shared/search";
import {
  benchmarkColumnKeys,
  dashboardMetricColumns,
  tableColumnRuns,
} from "../app/dashboard/table/column-registry";
import {
  ALWAYS_VISIBLE_TABLE_COLUMN_KEYS,
  searchedLabels,
  splitTableSearch,
  tableColumnView,
  tableSearchSuggestions,
  withSuggestion,
} from "../app/dashboard/table/column-views";
import { dashboardMetricValue } from "../app/dashboard/table/leaderboard-rows";
import { DEFAULT_GLOBAL_MODEL_FILTERS } from "../app/dashboard/url-state";
import { benchmarkDomainShares } from "../src/model-atlas/benchmarks/catalog";
import { BENCHMARK_KEYS } from "../src/model-atlas/benchmarks/registry";
import { minimalModelAtlasModel } from "./model-atlas-fixtures";

const documents = [
  { value: "sol", primary: ["GPT-6 Sol"] },
  { value: "solar", primary: ["GPT-6 Solar"] },
  { value: "other", primary: ["Grok-6 Sol"] },
];

assert.deepEqual(filterSearchDocuments("gpt*so", documents), ["sol", "solar"]);
assert.deepEqual(filterSearchDocuments("gpt*sol", documents), ["sol", "solar"]);
assert.deepEqual(filterSearchDocuments("gpt*so, grok", documents), ["sol", "solar", "other"]);
assert.deepEqual(filterSearchDocuments("sol", documents), ["sol", "solar", "other"]);
assert.deepEqual(filterSearchDocuments("ola", documents), []);
assert.deepEqual(filterSearchDocuments("gpt*xy", documents), []);
assert.deepEqual(filterSearchDocuments("gpt-", documents), ["sol", "solar"]);
assert.deepEqual(filterSearchDocuments("gpt-6", documents), ["sol", "solar"]);
assert.deepEqual(filterSearchDocuments("pt-", documents), []);
assert.deepEqual(filterSearchDocuments("gpt**so*", documents), ["sol", "solar"]);
// A query of many `*` stays quick on a text that almost matches; as chained `.*` it retried every split and took seconds.
const manyWildcardsStart = performance.now();
assert.deepEqual(
  filterSearchDocuments(`c${"*".repeat(8)}#`, [{ value: "run", primary: ["c".repeat(40)] }]),
  [],
);
assert.ok(performance.now() - manyWildcardsStart < 200);

assert.equal(hasSearchQuery(" , \n , "), false);
assert.equal(hasSearchQuery(" , gpt- , "), true);
assert.equal(hasSearchQuery("*"), true);

// Always-visible columns participate in the same relevance ranking as optional columns.
assert.deepEqual(tableColumnView("all", "change", {}), {
  matchedQuery: "change",
  searchMatchCount: 1,
  keys: [...ALWAYS_VISIBLE_TABLE_COLUMN_KEYS, "change"],
});
assert.deepEqual(tableColumnView("all", "intel", {}), {
  matchedQuery: "intel",
  searchMatchCount: 3,
  keys: [
    ...ALWAYS_VISIBLE_TABLE_COLUMN_KEYS,
    "aaIntelligenceIndex",
    "surgeIntelligenceIndex",
    "change",
  ],
});
assert.deepEqual(
  tableColumnView("cost", "unfindable-column", {}),
  tableColumnView("cost", "", {}),
  "A search without column matches retains the selected preset",
);

// A part that is a label's name, in any case, picks exactly the benchmark columns with a share of that label; a part that only starts the name searches names and descriptions.
const mathColumns = dashboardMetricColumns
  .filter(
    (column) =>
      column.group === "benchmarks" && benchmarkDomainShares(column.benchmark)?.math != null,
  )
  .map((column) => column.key);
assert.ok(mathColumns.length > 1);
assert.deepEqual(tableColumnView("all", " MATH ", {}).keys, [
  ...ALWAYS_VISIBLE_TABLE_COLUMN_KEYS,
  ...mathColumns,
  "change",
]);
assert.deepEqual(searchedLabels("hle, MATH"), [
  { domain: "math", name: "Math", benchmarks: mathColumns.length },
]);
assert.deepEqual(searchedLabels("mat"), []);
assert.ok(tableColumnView("all", "mat", {}).searchMatchCount < mathColumns.length);
assert.deepEqual(
  splitTableSearch("math, sol", {}, [
    { value: "tutor", primary: ["Math Tutor"] },
    { value: "sol", primary: ["GPT-6 Sol"] },
  ]),
  { columnQuery: "math", modelQuery: " sol" },
  "A label's name picks its columns before a model's name narrows the rows",
);
// The field suggests for the part being typed: a label until the part names it in full, and a pick replaces that part alone.
assert.deepEqual(
  tableSearchSuggestions("hle, mat").map(({ kind, name }) => [kind, name]),
  [["label", "Math"]],
);
assert.deepEqual(
  tableSearchSuggestions("math").filter(({ kind }) => kind === "label"),
  [],
);
assert.deepEqual(tableSearchSuggestions("hle, "), []);
assert.equal(withSuggestion("hle, mat", "Math"), "hle, Math");
assert.equal(withSuggestion("mat", "Math"), "Math");

const communityTooltips = {
  tmbIndex: { title: "Trust Me Bro Index", body: "Overall practical capability." },
  slopIndex: { title: "Slop Index", body: "Visual quality of frontend design and animation." },
};
assert.deepEqual(
  tableColumnView("scores", "", communityTooltips).keys.filter(
    (key) => key === "tmbIndex" || key === "slopIndex",
  ),
  ["tmbIndex", "slopIndex"],
);
assert.equal(tableColumnView("all", "", {}).keys.includes("slopIndex"), false);
assert.equal(
  tableColumnView("all", "", { slopIndex: communityTooltips.slopIndex }).keys.includes("tmbIndex"),
  false,
);
assert.deepEqual(tableColumnView("all", "slop", communityTooltips).keys, [
  ...ALWAYS_VISIBLE_TABLE_COLUMN_KEYS,
  "slopIndex",
  "change",
]);
assert.equal(
  tableColumnView("all", "animation", communityTooltips).keys.includes("slopIndex"),
  true,
);
assert.deepEqual(tableColumnRuns(["tmbIndex", "slopIndex"]), [
  { group: "indexes", first: 0, benchmarks: 2 },
]);
// Every benchmark's columns run score, cost, time, tokens, even where a source reports only some of them.
const measureOrder = ["score", "cost", "seconds", "tokens"];
for (const benchmark of BENCHMARK_KEYS) {
  const measures = benchmarkColumnKeys(benchmark).map((key) => {
    const column = dashboardMetricColumns.find((candidate) => candidate.key === key)!;
    return column.group === "tasks" ? column.metric.replace("output_", "") : "score";
  });
  const ranks = measures.map((measure) => measureOrder.indexOf(measure));
  assert.deepEqual(
    ranks,
    [...ranks].sort((left, right) => left - right),
    `${benchmark} columns run ${measures.join(", ")}`,
  );
}
const slopColumn = dashboardMetricColumns.find((column) => column.key === "slopIndex")!;
const unrankedModel = minimalModelAtlasModel({ id: "test/model", name: "Test model" });
assert.equal(slopColumn.direction, "ascending");
assert.equal(
  dashboardMetricValue(
    { ...unrankedModel, community_indexes: { slop: { best: 3, worst: 5 } } },
    slopColumn,
  ),
  3,
);
assert.equal(dashboardMetricValue(unrankedModel, slopColumn), null);

// Narrowing provider or cost must not promote a weak fuzzy match after an exact match is excluded.
const models = [
  {
    ...minimalModelAtlasModel({ id: "openai/gpt-5-mini", name: "GPT-5 mini" }),
    provider: "OpenAI",
    cost: { blended_price: 2 },
  },
  {
    ...minimalModelAtlasModel({ id: "google/gemini-3-flash", name: "Gemini 3 Flash" }),
    provider: "Google",
    cost: { blended_price: 1 },
  },
];
// The fixtures carry no release dates, so these checks look across every date.
const everyDate: GlobalModelFilters = { ...DEFAULT_GLOBAL_MODEL_FILTERS, days: "all" };
for (const filters of [
  { ...everyDate, q: "mini", provider: ["google"] },
  { ...everyDate, q: "mini", "max-cost": 1 },
]) {
  assert.deepEqual(
    filterByGlobalModelFilters(models, (model) => model, filters, null),
    [],
  );
  const rows = models.map((model) => ({ model }));
  assert.deepEqual(
    filterByGlobalModelFilters(rows, (row) => row.model, filters, null),
    [],
  );
}

// Top N keeps the strongest N of what the other filters admit, not those of them that rank in the whole snapshot's top N.
const rankedModels = Array.from({ length: 31 }, (_, index) => ({
  ...minimalModelAtlasModel({ id: `lab/model-${index}`, name: `Model ${index}` }),
  provider: index % 2 === 0 ? "OpenAI" : "Google",
  scores: {
    intelligence_score: 50 - index,
    agentic_score: 50,
    speed_score: null,
    value_score: null,
  },
}));
assert.deepEqual(
  filterByGlobalModelFilters(
    rankedModels,
    (model) => model,
    { ...everyDate, provider: ["google"], rank: 10 },
    null,
  ),
  rankedModels.filter((_, index) => index % 2 === 1).slice(0, 10),
);
