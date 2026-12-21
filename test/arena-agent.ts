/** Protect Arena Agent's dataset identities, task resources, refresh order, and failed-fetch cache preservation. */

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import { loadSchemaSql } from "../src/model-atlas/database/schema";
import { processArenaAgentDatasetRows } from "../src/model-atlas/sources/arena/agent";
import {
  arenaAgentRuntime,
  readArenaAgentRawCache,
} from "../src/model-atlas/sources/arena/agent-runtime";
import {
  ARENA_WEBDEV_DATASET_URL,
  arenaRefreshIsCurrent,
  fetchArenaDataset,
} from "../src/model-atlas/sources/arena/dataset";

const datasetRow = {
  model_name: "Example Model (High)",
  organization: "Test",
  score: 0.12,
  rank: 1,
  category: "overall",
  leaderboard_publish_date: "2026-10-16",
  cost_per_task_p50: 6.19,
  output_tokens_per_task_p50: 36_379,
};
const rows = processArenaAgentDatasetRows([datasetRow]);
const datasetPage = (values: unknown[], offset = 0, total = values.length) => ({
  rows: values.map((row, index) => ({ row_idx: offset + index, row, truncated_cells: [] })),
  num_rows_total: total,
  partial: false,
});

test("Agent identities preserve precision variants and reject opaque qualifiers", () => {
  const baseModel = "NVIDIA-Nemotron-3.5-Super-VL-120B-A12B";
  const ordinary = { ...datasetRow, model_name: baseModel, organization: "NVIDIA", rank: 2 };
  const quantized = { ...ordinary, model_name: `${baseModel} (NVFP4)`, rank: 3 };
  const parsed = processArenaAgentDatasetRows([datasetRow, ordinary, quantized]);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[1]?.base_model, baseModel);
  assert.equal(parsed[2]?.base_model, `${baseModel}-NVFP4`);
  assert.equal(parsed[2]?.model, quantized.model_name);
  assert.equal(parsed[2]?.reasoning_effort, null);
  assert.throws(
    () =>
      processArenaAgentDatasetRows([
        datasetRow,
        { ...ordinary, model_name: `${baseModel} (opaque configuration)` },
      ]),
    /Ambiguous Arena Agent dataset identity/,
  );
});

test("Agent reads task cost and output tokens, keeps unpublished amounts empty, and rejects a missing column", () => {
  assert.equal(rows[0]?.cost_per_task_usd, 6.19);
  assert.equal(rows[0]?.output_tokens_per_task, 36_379);
  const [unpriced] = processArenaAgentDatasetRows([{ ...datasetRow, cost_per_task_p50: null }]);
  assert.equal(unpriced?.cost_per_task_usd, null);
  assert.equal(unpriced?.output_tokens_per_task, 36_379);
  const { cost_per_task_p50: _cost, ...renamedColumn } = datasetRow;
  assert.throws(
    () => processArenaAgentDatasetRows([renamedColumn]),
    /Invalid Arena Agent dataset row/,
  );
});

test("a newer or same-day publication replaces cached rows, while an older or failed one keeps them and their timestamp", async (t) => {
  let respond = () => new Response("unavailable", { status: 403 });
  const publish = (values: object) => () =>
    new Response(JSON.stringify(datasetPage([{ ...datasetRow, ...values }])));
  t.mock.method(globalThis, "fetch", async () => respond());
  const refresh = () =>
    arenaAgentRuntime.snapshot(
      { rows, fetchedAt: 1000 },
      { last_fetch_epoch_seconds: 1000, source_input_count: 1, cache_hit: false, refreshed: false },
      {},
      new Map(),
      2000,
    );
  const failed = await refresh();
  assert.deepEqual(failed.rows, rows);
  assert.equal(failed.sourceStatus.fetchedAt, 1000);
  respond = publish({ leaderboard_publish_date: "2026-10-15", score: 0.19 });
  const older = await refresh();
  assert.deepEqual(older.rows, rows);
  assert.equal(older.sourceStatus.fetchedAt, 1000);
  for (const published of ["2026-10-16", "2026-10-20"]) {
    respond = publish({ leaderboard_publish_date: published, score: 0.19, cost_per_task_p50: 5 });
    const accepted = await refresh();
    assert.equal(accepted.rows.length, 1);
    assert.equal(accepted.rows[0]?.score, 0.19);
    assert.equal(accepted.rows[0]?.cost_per_task_usd, 5);
    assert.equal(accepted.rows[0]?.observed_at, published);
    assert.notEqual(accepted.sourceStatus.fetchedAt, 1000);
  }
});

test("publication guard prevents date downgrades and prefers the website within one day", () => {
  const site = {
    source_url: "https://arena.ai/leaderboard/code/webdev",
    observed_at: "2026-10-19",
  };
  const fallback = { source_url: ARENA_WEBDEV_DATASET_URL, observed_at: "2026-10-19" };
  assert.equal(arenaRefreshIsCurrent([site], [fallback]), false);
  assert.equal(arenaRefreshIsCurrent([fallback], [site]), true);
  assert.equal(arenaRefreshIsCurrent([fallback], [fallback]), true);
  assert.equal(arenaRefreshIsCurrent([{ ...site, observed_at: null }], [fallback]), true);
  assert.equal(arenaRefreshIsCurrent([site], [{ ...fallback, observed_at: null }]), false);
  assert.equal(arenaRefreshIsCurrent([site], [{ ...fallback, observed_at: "2026-10-20" }]), true);
});

test("dataset pagination rejects partial and inconsistent pages", async (t) => {
  let pages: unknown[] = [
    datasetPage(
      Array.from({ length: 100 }, () => datasetRow),
      0,
      101,
    ),
    datasetPage([datasetRow], 100, 101),
  ];
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify(pages.shift())));
  assert.equal((await fetchArenaDataset("agent")).length, 101);
  pages = [{ ...datasetPage([datasetRow]), partial: true }];
  await assert.rejects(fetchArenaDataset("agent"), /Incomplete/);
  pages = [
    datasetPage(
      Array.from({ length: 100 }, () => datasetRow),
      0,
      101,
    ),
    datasetPage([datasetRow], 100, 102),
  ];
  await assert.rejects(fetchArenaDataset("agent"), /Incomplete/);
});

test("Agent SQLite roundtrip preserves publication and resources, and a cache from another source is refused", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(await loadSchemaSql());
    arenaAgentRuntime.write(db, {
      arena_agent: {
        rows,
        sourceStatus: {
          source: "arena_agent",
          fetchedAt: 2000,
          sourceInputCount: rows.length,
          sourceRowStates: [],
        },
      },
    });
    assert.deepEqual(readArenaAgentRawCache(db), { rows, fetchedAt: 2000 });
    db.exec("UPDATE arena_agent_raw_rows SET url = 'https://example.com/alternate-data'");
    assert.equal(readArenaAgentRawCache(db), null);
  } finally {
    db.close();
  }
});
