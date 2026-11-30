/** Proves atomic publication, private recovery, cloud read caching, and stat-invalidated explicit local display reads. */

import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Readable, Writable } from "node:stream";
import { gunzipSync, gzipSync } from "node:zlib";

import type { Storage } from "@google-cloud/storage";

import { GET as dashboardGET } from "../app/api/dashboard/route";
import { GET as changesGET } from "../app/api/llm-stats/changes/route";
import { GET as modelGET } from "../app/api/llm-stats/models/[...id]/route";
import { GET } from "../app/api/llm-stats/route";
import { publicJsonPayload, serializedPublicJson } from "../app/api/public-json";
import { GET as indexGET } from "../app/api/timeline/route";
import {
  readChangeHistory,
  readDisplayPayload,
  readTimelineDataset,
} from "../src/model-atlas/database/runtime-snapshot";
import { openDatabase } from "../src/model-atlas/database/schema";
import { SnapshotConflictError, SnapshotStorage } from "../src/model-atlas/database/snapshots/gcs";
import {
  parseSnapshotManifest,
  type SnapshotData,
  snapshotDataHash,
  snapshotObject,
  snapshotVersions,
} from "../src/model-atlas/database/snapshots/manifest";
import { SNAPSHOT_PRESERVATION_VERSION } from "../src/model-atlas/stats/payload/snapshot-preservation";
import type { ModelAtlasPayload } from "../src/model-atlas/stats/types";
import { DEFAULT_TIMELINE_PARAMETERS } from "../src/model-atlas/timeline/calibration";
import type { HistoricalDataset } from "../src/model-atlas/timeline/schemas";
import { minimalModelAtlasModel, minimalModelAtlasPayload } from "./model-atlas-fixtures";

const snapshotOf = (
  payload: ModelAtlasPayload,
  artifacts: Partial<Omit<SnapshotData, "payload">> = {},
): SnapshotData => ({
  payload,
  timeline: null,
  communityRankings: [],
  changeHistory: [],
  ...artifacts,
});

type StoredObject = { bytes: Buffer; generation: string; metadata: Record<string, unknown> };
const objects = new Map<string, StoredObject>();
let generation = 0;
let failUpload = false;
let failCheckpointUpload = false;
let loseCommitResponse = false;
let failRetirement = false;
let publishBeforeLostResponse: (() => Promise<void>) | null = null;
const storage = {
  bucket(bucket: string) {
    return {
      file(name: string, options?: { generation: string }) {
        const key = `${bucket}/${name}`;
        const get = () => {
          const object = objects.get(key);
          if (!object || (options?.generation && options.generation !== object.generation)) {
            throw Object.assign(new Error("Not found"), { code: 404 });
          }
          return object;
        };
        return {
          async getMetadata() {
            return [{ generation: get().generation }];
          },
          createReadStream() {
            return Readable.from(
              (async function* () {
                yield get().bytes;
              })(),
            );
          },
          createWriteStream(options: {
            preconditionOpts: { ifGenerationMatch: string | number };
            metadata: Record<string, unknown>;
          }) {
            const chunks: Buffer[] = [];
            const save = this.save.bind(this);
            return new Writable({
              write(chunk, _encoding, callback) {
                if (failCheckpointUpload)
                  return callback(new Error("Interrupted checkpoint upload"));
                chunks.push(chunk);
                callback();
              },
              final(callback) {
                save(Buffer.concat(chunks), options).then(() => callback(), callback);
              },
            });
          },
          async save(
            bytes: Buffer,
            options: {
              preconditionOpts: { ifGenerationMatch: string | number };
              metadata: Record<string, unknown>;
            },
          ) {
            if (failUpload && name.endsWith("payload.json.gz"))
              throw new Error("Interrupted upload");
            if (name.endsWith("payload.json.gz")) assert.equal(bucket, "public-bucket");
            if (name.endsWith("database.sqlite.gz")) assert.equal(bucket, "private-bucket");
            const expected = String(options.preconditionOpts.ifGenerationMatch);
            if (expected !== (objects.get(key)?.generation ?? "0")) {
              throw Object.assign(new Error("Precondition failed"), { code: 412 });
            }
            objects.set(key, {
              bytes,
              generation: String(++generation),
              metadata: options.metadata,
            });
            if (name === "current.json" && publishBeforeLostResponse) {
              const publish = publishBeforeLostResponse;
              publishBeforeLostResponse = null;
              await publish();
              throw new Error("Lost commit response after a newer publication");
            }
            if (loseCommitResponse && name === "current.json")
              throw new Error("Lost commit response");
          },
          async setMetadata(metadata: Record<string, unknown>) {
            if (failRetirement) throw new Error("Retirement unavailable");
            Object.assign(get().metadata, metadata);
          },
        };
      },
    };
  },
} as unknown as Storage;

await mkdir(".cache", { recursive: true });
const workspace = await mkdtemp(resolve(".cache/snapshot-test-"));
const originalCwd = process.cwd();
const originalFetch = globalThis.fetch;
const originalBucket = process.env.MODEL_ATLAS_SNAPSHOT_BUCKET;
const originalEnvironment = {
  NODE_ENV: process.env.NODE_ENV,
  VERCEL: process.env.VERCEL,
  MODEL_ATLAS_LOCAL_DATABASE: process.env.MODEL_ATLAS_LOCAL_DATABASE,
};
const originalNow = Date.now;
try {
  const checkpoint = join(workspace, "database.sqlite");
  const checkpointBytes = Buffer.alloc(256 * 1024);
  for (let index = 0; index < checkpointBytes.length; index++) checkpointBytes[index] = index % 251;
  await writeFile(checkpoint, checkpointBytes);
  const payload = minimalModelAtlasPayload({
    fetchedAt: 100,
    models: [
      {
        ...minimalModelAtlasModel({ id: "test/model", name: "Test model" }),
        provider: "openai",
        release_date: "1970-01-01",
      },
    ],
  });
  payload.metadata.scoring.snapshot_preservation_version = SNAPSHOT_PRESERVATION_VERSION - 1;
  const store = new SnapshotStorage("public-bucket", "private-bucket", storage);
  assert.throws(() => new SnapshotStorage("same", "same", storage), /separate/);
  assert.throws(() => parseSnapshotManifest({ version: "../private" }), /invalid/);
  const empty = await store.current();
  assert.deepEqual(empty, { manifest: null, generation: 0 });
  await assert.rejects(
    store.publish(checkpoint, snapshotOf({ ...payload, models: [] }), empty),
    /empty/,
  );
  await assert.rejects(
    store.publish(
      checkpoint,
      snapshotOf({
        ...payload,
        models: payload.models.map((model) => ({
          ...model,
          scores: { ...model.scores, intelligence_score: NaN },
        })),
      }),
      empty,
    ),
    /readers would reject/,
  );
  await assert.rejects(
    store.publish(join(workspace, "missing.sqlite"), snapshotOf(payload), empty),
    /ENOENT/,
  );
  assert.equal(objects.size, 0, "Failed streaming reads must not start publication");
  const evidence = '{"source_table":"benchmark_catalog","record":{}}\n';
  const first = await store.publish(checkpoint, snapshotOf(payload), empty, evidence);
  const evidenceObject = objects.get(
    `private-bucket/evidence/1970-01-01T00:01:40.000Z-${first.manifest.version}.jsonl.gz`,
  )!;
  assert.equal(gunzipSync(evidenceObject.bytes).toString("utf8"), evidence);
  const committed = await store.current();
  assert.equal(committed.manifest?.version, first.manifest.version);
  assert.equal(
    objects.has(`public-bucket/${snapshotObject(first.manifest.version, "checkpoint")}`),
    false,
  );
  const restored = join(workspace, "restored.sqlite");
  assert.deepEqual(await store.restore(first.manifest, restored), snapshotOf(payload));
  assert.deepEqual(
    await readFile(restored),
    checkpointBytes,
    "Multi-chunk compression restores every byte",
  );
  await assert.rejects(store.restore(first.manifest, restored), /EEXIST/);
  const checkpointObject = objects.get(
    `private-bucket/${snapshotObject(first.manifest.version, "checkpoint")}`,
  )!;
  const intactCheckpoint = checkpointObject.bytes;
  checkpointObject.bytes = gzipSync("tampered");
  const tampered = join(workspace, "tampered.sqlite");
  await assert.rejects(store.restore(first.manifest, tampered), /checksum/);
  await assert.rejects(readFile(tampered), { code: "ENOENT" });
  checkpointObject.bytes = intactCheckpoint;

  failUpload = true;
  await assert.rejects(
    store.publish(checkpoint, snapshotOf(payload), committed),
    /publication failed/,
  );
  assert.equal((await store.current()).manifest?.version, first.manifest.version);
  assert.equal(
    objects.get(`private-bucket/${snapshotObject(first.manifest.version, "checkpoint")}`)?.metadata
      .customTime,
    undefined,
  );
  failUpload = false;

  failCheckpointUpload = true;
  await assert.rejects(
    store.publish(checkpoint, snapshotOf(payload), committed),
    /publication failed/,
  );
  assert.equal(
    (await store.current()).manifest?.version,
    first.manifest.version,
    "A failed checkpoint stream cannot advance the manifest even if both public artifacts upload",
  );
  failCheckpointUpload = false;

  const competing = await Promise.allSettled([
    store.publish(checkpoint, snapshotOf(payload), committed),
    store.publish(checkpoint, snapshotOf(payload), committed),
  ]);
  assert.equal(competing.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(competing.filter((result) => result.status === "rejected").length, 1);
  assert.ok(
    competing.some(
      (result) => result.status === "rejected" && result.reason instanceof SnapshotConflictError,
    ),
  );
  assert.ok(
    objects.get(`private-bucket/${snapshotObject(first.manifest.version, "checkpoint")}`)?.metadata
      .customTime,
  );
  assert.equal(
    evidenceObject.metadata.customTime,
    undefined,
    "Retiring a publication keeps its evidence",
  );
  loseCommitResponse = true;
  const recoveredCommit = await store.publish(
    checkpoint,
    snapshotOf(payload),
    await store.current(),
  );
  assert.equal((await store.current()).manifest?.version, recoveredCommit.manifest.version);
  loseCommitResponse = false;
  failRetirement = true;
  const warned = await store.publish(checkpoint, snapshotOf(payload), await store.current());
  assert.equal(warned.maintenance_warnings.length, 2);
  assert.equal((await store.current()).manifest?.version, warned.manifest.version);
  failRetirement = false;

  Object.assign(process.env, { NODE_ENV: "development", VERCEL: "0" });
  delete process.env.MODEL_ATLAS_SNAPSHOT_BUCKET;
  await assert.rejects(readDisplayPayload(), /MODEL_ATLAS_SNAPSHOT_BUCKET/);
  process.env.MODEL_ATLAS_SNAPSHOT_BUCKET = "public-bucket";
  let clock = 1000;
  Date.now = () => clock;
  let manifestReads = 0;
  let payloadReads = 0;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    const object = objects.get(url.pathname.slice(1));
    assert.ok(object, `Unexpected object request: ${url.pathname}`);
    if (url.pathname.endsWith("current.json")) {
      assert.equal(
        init?.cache,
        "no-store",
        "Manifest freshness must remain independent of artifact caching",
      );
      manifestReads++;
      if (new Headers(init?.headers).get("if-none-match") === object.generation)
        return new Response(null, { status: 304 });
    } else {
      assert.equal(
        init?.cache,
        "force-cache",
        "Immutable artifacts must use the persistent fetch cache",
      );
      payloadReads++;
    }
    return new Response(new Uint8Array(object.bytes), { headers: { etag: object.generation } });
  };
  const [read, concurrent] = await Promise.all([readDisplayPayload(), readDisplayPayload()]);
  assert.equal(read, concurrent);
  assert.deepEqual(read.models, payload.models, "Local development must read the GCS snapshot");
  assert.equal(
    read.metadata.scoring.snapshot_preservation_version,
    SNAPSHOT_PRESERVATION_VERSION - 1,
    "Refreshing display metadata must not mark older scored rows as compatible with today's policy",
  );
  assert.equal(manifestReads, 1);
  assert.equal(payloadReads, 1);
  await readDisplayPayload();
  assert.equal(manifestReads, 1);

  delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = "http://localhost/api/dashboard";
  const firstResponse = await dashboardGET(new Request(url));
  assert.equal(firstResponse.status, 200);
  const firstBody = await firstResponse.json();
  assert.deepEqual(firstBody, publicJsonPayload(read, { kind: "dashboard" }, "http://localhost"));
  assert.equal(firstBody.models[0]?.logo, "http://localhost/provider-icons/openai.svg");
  const forwardedResponse = await dashboardGET(
    new Request(url, {
      headers: { "X-Forwarded-Host": "attacker.test", "X-Forwarded-Proto": "https" },
    }),
  );
  assert.deepEqual(
    await forwardedResponse.json(),
    firstBody,
    "A client's forwarding headers must not choose the address written into a response that is cached for other callers",
  );
  process.env.VERCEL_PROJECT_PRODUCTION_URL = "atlas.test";
  const productionResponse = await dashboardGET(new Request(url));
  delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  assert.equal(
    (await productionResponse.json()).models[0].logo,
    "https://atlas.test/provider-icons/openai.svg",
    "The site's production domain, where known, is the address every host answers with",
  );
  const etag = firstResponse.headers.get("etag")!;
  assert.ok(etag.startsWith('W/"'));
  assert.equal(
    serializedPublicJson(read, { kind: "dashboard" })!.etag,
    etag,
    "The page must start the dashboard's refreshes from the validator the endpoint answers to",
  );
  assert.equal(
    serializedPublicJson(read, { kind: "dashboard" }, "https://atlas.test")!.etag,
    etag,
    "The validator identifies the snapshot's view whichever site address its URLs carry",
  );
  assert.equal(firstResponse.headers.get("cache-control"), "public, max-age=60");
  for (const validator of [etag, etag.slice(2), `"other", ${etag}`, "*"]) {
    const response = await dashboardGET(
      new Request(url, { headers: { "If-None-Match": validator } }),
    );
    assert.equal(response.status, 304);
    assert.equal(await response.text(), "");
    assert.equal(response.headers.get("etag"), etag);
  }
  const scoreResponse = await GET(
    new Request("http://localhost/api/llm-stats", {
      headers: { "If-None-Match": etag },
    }),
  );
  assert.equal(
    scoreResponse.status,
    200,
    "An ETag for a different slice must not suppress the body",
  );
  const modelId = read.models[0]!.id!;
  const modelResponse = await modelGET(
    new Request(`http://localhost/api/llm-stats/models/${modelId}`),
    { params: Promise.resolve({ id: modelId.split("/") }) },
  );
  assert.equal(modelResponse.status, 200);
  assert.equal((await modelResponse.json()).id, modelId, "A model id keeps its provider slash");
  const missingModel = await modelGET(new Request("http://localhost/api/llm-stats/models/x/y"), {
    params: Promise.resolve({ id: ["x", "y"] }),
  });
  assert.equal(missingModel.status, 404);
  assert.equal(
    missingModel.headers.get("cache-control"),
    "no-store",
    "A missing model is never cached, so it answers as soon as a snapshot adds it",
  );
  assert.equal(manifestReads, 1, "API revalidation reuses the existing snapshot freshness window");
  clock += 31_000;
  await readDisplayPayload();
  assert.equal(manifestReads, 2);
  assert.equal(payloadReads, 1, "304 revalidation must not redownload the payload");

  const next = await store.publish(
    checkpoint,
    snapshotOf({ ...payload, fetched_at_epoch_seconds: 200 }),
    await store.current(),
  );
  clock += 31_000;
  const nextManifestObject = objects.get("public-bucket/current.json")!;
  const validManifestBytes = nextManifestObject.bytes;
  const invalidCheckpoint = join(workspace, "invalid-manifest.sqlite");
  for (const [manifest, error] of [
    [{ ...next.manifest, fetched_at_epoch_seconds: 201 }, /timestamp/],
    [{ ...next.manifest, data_sha256: "0".repeat(64) }, /fingerprint/],
  ] as const) {
    nextManifestObject.bytes = Buffer.from(JSON.stringify(manifest));
    if (error.source === "timestamp") await assert.rejects(readDisplayPayload(), error);
    await assert.rejects(store.restore(manifest, invalidCheckpoint), error);
    await assert.rejects(readFile(invalidCheckpoint), { code: "ENOENT" });
  }
  nextManifestObject.bytes = validManifestBytes;
  const artifact = objects.get(
    `public-bucket/${snapshotObject(next.manifest.version, "payload")}`,
  )!;
  const goodBytes = artifact.bytes;
  artifact.bytes = Buffer.from("corrupted");
  clock += 31_000;
  await assert.rejects(readDisplayPayload(), /checksum/);
  const failedResponse = await GET(new Request(url, { headers: { "If-None-Match": etag } }));
  assert.equal(
    failedResponse.status,
    500,
    "Failed snapshot validation must not return a stale 304",
  );
  assert.equal(failedResponse.headers.get("cache-control"), "no-store");
  artifact.bytes = goodBytes;
  assert.equal(
    (await readDisplayPayload()).fetched_at_epoch_seconds,
    200,
    "failed reads must not cache the new ETag",
  );
  const changedResponse = await GET(new Request(url, { headers: { "If-None-Match": etag } }));
  assert.equal(changedResponse.status, 200);
  assert.notEqual(changedResponse.headers.get("etag"), etag);
  assert.equal((await changedResponse.json()).fetched_at_epoch_seconds, 200);

  const variant = minimalModelAtlasModel({ id: "test/other", name: "Other model" });
  const ordered = { ...payload, models: [...payload.models, variant] };
  const reordered = structuredClone(ordered);
  reordered.fetched_at_epoch_seconds = 500;
  reordered.models.reverse();
  reordered.models[0]!.benchmark_dates = { gpqa: "2026-09-03" };
  reordered.models[0]!.logo = "updated artwork";
  reordered.metadata.scoring.snapshot_preservation_version = SNAPSHOT_PRESERVATION_VERSION;
  assert.equal(
    snapshotDataHash(snapshotOf(ordered)),
    snapshotDataHash(snapshotOf(reordered)),
    "Refresh metadata, artwork, and row ordering do not create data versions",
  );
  const observed = {
    ...ordered,
    benchmark_observations: {
      probe: [
        {
          model_id: "test/model",
          model: "Test model",
          base_model: "Test model",
          reasoning_effort: null,
          canonical_value: 0.5,
          observed_at: "2026-09-01",
        },
      ],
    },
  };
  const reobserved = structuredClone(observed);
  reobserved.benchmark_observations.probe[0]!.observed_at = "2026-09-02";
  assert.equal(snapshotDataHash(snapshotOf(observed)), snapshotDataHash(snapshotOf(reobserved)));
  reobserved.benchmark_observations.probe[0]!.canonical_value = 0.500001;
  assert.notEqual(
    snapshotDataHash(snapshotOf(observed)),
    snapshotDataHash(snapshotOf(reobserved)),
    "Real data changes have no arbitrary magnitude threshold",
  );
  for (const change of [
    { cost: { blended_price: 1.25 } },
    { speed: { ...variant.speed, e2e_latency_seconds_median: 5 } },
    { benchmarks: { gpqa: 0.75 } },
    { release_date: "2026-09-03" },
  ]) {
    const modified = { ...ordered, models: [{ ...variant, ...change }, ...payload.models] };
    assert.notEqual(snapshotDataHash(snapshotOf(ordered)), snapshotDataHash(snapshotOf(modified)));
  }

  const dataVersion = (score: number) => {
    const version = structuredClone(payload);
    version.fetched_at_epoch_seconds = 300 + score;
    for (const model of version.models) model.scores.speed_score = score;
    return version;
  };
  const a = (await store.current()).manifest!;
  await writeFile(checkpoint, "checkpoint B");
  const b = await store.publish(checkpoint, snapshotOf(dataVersion(21)), await store.current());
  assert.deepEqual(
    b.manifest.previous.map((entry) => entry.version),
    [a.version],
  );
  let refreshed = b;
  for (let run = 0; run < 4; run++) {
    await writeFile(checkpoint, `checkpoint B refresh ${run}`);
    refreshed = await store.publish(
      checkpoint,
      snapshotOf({ ...dataVersion(21), fetched_at_epoch_seconds: 400 + run }),
      await store.current(),
    );
    assert.deepEqual(
      refreshed.manifest.previous,
      b.manifest.previous,
      "Repeated identical data cannot displace a distinct recovery point",
    );
    assert.equal(refreshed.manifest.data_sha256, b.manifest.data_sha256);
  }
  const latestCheckpoint = join(workspace, "latest-bookkeeping.sqlite");
  await store.restore(refreshed.manifest, latestCheckpoint);
  assert.equal(await readFile(latestCheckpoint, "utf8"), "checkpoint B refresh 3");
  assert.equal(refreshed.manifest.fetched_at_epoch_seconds, 403);

  const c = await store.publish(checkpoint, snapshotOf(dataVersion(22)), await store.current());
  const d = await store.publish(checkpoint, snapshotOf(dataVersion(23)), await store.current());
  assert.deepEqual(
    d.manifest.previous.map((entry) => entry.version),
    [c.manifest.version, refreshed.manifest.version, a.version],
  );
  const e = await store.publish(checkpoint, snapshotOf(dataVersion(24)), await store.current());
  assert.deepEqual(
    e.manifest.previous.map((entry) => entry.version),
    [d.manifest.version, c.manifest.version, refreshed.manifest.version],
  );
  for (const entry of snapshotVersions(e.manifest)) {
    for (const [bucket, kind] of [
      ["public-bucket", "payload"],
      ["private-bucket", "checkpoint"],
    ] as const) {
      assert.equal(
        objects.get(`${bucket}/${snapshotObject(entry.version, kind)}`)!.metadata.customTime,
        undefined,
        "Current and three recovery versions are not eligible for timed cleanup",
      );
    }
  }
  assert.ok(
    objects.get(`public-bucket/${snapshotObject(a.version, "payload")}`)!.metadata.customTime,
    "Displaced data starts archive cleanup only after the new manifest commits",
  );
  assert.throws(() => parseSnapshotManifest({ ...e.manifest, previous: [e.manifest] }), /distinct/);

  const returned = await store.publish(
    checkpoint,
    snapshotOf(dataVersion(22)),
    await store.current(),
  );
  assert.equal(returned.manifest.previous.length, 3);
  assert.deepEqual(
    returned.manifest.previous.map((entry) => entry.version),
    [e.manifest.version, d.manifest.version, refreshed.manifest.version],
  );
  assert.equal(
    new Set(snapshotVersions(returned.manifest).map((entry) => entry.data_sha256)).size,
    4,
    "Returning to an older state cannot keep duplicate data in recovery slots",
  );

  const rollbackTarget = returned.manifest.previous[2]!;
  await assert.rejects(
    store.rollback("not-retained", join(workspace, "unknown.sqlite")),
    /recovery history/,
  );
  const rollbackArtifact = objects.get(
    `private-bucket/${snapshotObject(rollbackTarget.version, "checkpoint")}`,
  )!;
  const intact = rollbackArtifact.bytes;
  rollbackArtifact.bytes = Buffer.from("corrupt checkpoint");
  await assert.rejects(
    store.rollback(rollbackTarget.version, join(workspace, "corrupt-rollback.sqlite")),
    /checksum/,
  );
  assert.equal((await store.current()).manifest!.version, returned.manifest.version);
  rollbackArtifact.bytes = intact;
  const rollbackPath = join(workspace, "rollback.sqlite");
  const rollback = await store.rollback(rollbackTarget.version, rollbackPath);
  assert.equal(await readFile(rollbackPath, "utf8"), "checkpoint B refresh 3");
  assert.equal(rollback.manifest.data_sha256, rollbackTarget.data_sha256);
  assert.notEqual(rollback.manifest.version, rollbackTarget.version);
  assert.equal(rollback.manifest.previous[0]!.version, returned.manifest.version);
  assert.equal(
    snapshotVersions(rollback.manifest).some((entry) => entry.version === rollbackTarget.version),
    false,
  );

  publishBeforeLostResponse = async () => {
    await store.publish(checkpoint, snapshotOf(dataVersion(31)), await store.current());
  };
  const overtaken = await store.publish(
    checkpoint,
    snapshotOf(dataVersion(30)),
    await store.current(),
  );
  const newest = (await store.current()).manifest!;
  assert.equal(newest.previous[0]!.version, overtaken.manifest.version);
  assert.equal(
    objects.get(`public-bucket/${snapshotObject(overtaken.manifest.version, "payload")}`)!.metadata
      .customTime,
    undefined,
    "Lost responses must not retire a publication retained by its successor",
  );
  assert.deepEqual(
    await store.migrateRetention(),
    newest,
    "Migration must leave an existing populated recovery history intact",
  );

  const currentObject = objects.get("public-bucket/current.json")!;
  currentObject.bytes = Buffer.from("null");
  await assert.rejects(
    store.current(),
    /invalid/,
    "A corrupt manifest must not be treated as an empty store eligible for seeding",
  );
  const { data_sha256: _hash, previous: _previous, ...oldManifest } = newest;
  currentObject.bytes = Buffer.from(JSON.stringify(oldManifest));
  await assert.rejects(store.current(), /migrate-retention/);
  const objectCount = objects.size;
  const migrated = await store.migrateRetention();
  assert.equal(migrated.version, newest.version);
  assert.equal(migrated.data_sha256, newest.data_sha256);
  assert.deepEqual(migrated.previous, []);
  assert.equal(objects.size, objectCount, "Manifest migration must not rewrite data artifacts");
  assert.deepEqual(
    await store.migrateRetention(),
    migrated,
    "Repeated migration must not discard initialized retention history",
  );
  const historicalModels = [
    {
      id: "old",
      family: "old",
      name: "Old model",
      provider: "Lab",
      effort: null,
      releaseDate: "2020-01-01",
      current: false,
    },
  ];
  const reference = { id: "reference", capturedAt: "2026-09-15", models: 1 };
  const roots = { intelligence: "root-i", agentic: "root-a" };
  const index: HistoricalDataset = {
    releaseId: "release",
    capturedAt: "2026-09-15",
    reference,
    rootBenchmarkIds: roots,
    models: historicalModels,
    benchmarks: [],
    observations: [],
    archiveEntries: 0,
    portfolios: [],
    sourceReleases: [],
    conflicts: 0,
    scale: {
      qualityTransform: "linear",
      id: "scale",
      parentId: null,
      parameters: DEFAULT_TIMELINE_PARAMETERS,
      minimumReferenceConfidence: 0.6,
      reference,
      rootBenchmarkIds: roots,
      models: historicalModels,
      benchmarks: [],
      observations: [],
      dimensions: { intelligence: { nodes: [], links: [] }, agentic: { nodes: [], links: [] } },
    },
    displayAnchors: {
      mode: "models",
      lowModelId: "name:gpt-4-mar-2023::unknown",
      highModelId: "name:claude-opus-4-5::unknown",
      lowScore: 100,
      highScore: 150,
      pointsPerDeviation: 20,
    },
    prepared: {
      parameters: DEFAULT_TIMELINE_PARAMETERS,
      evidence: { cells: [], predictors: [] },
      calibrations: { intelligence: { estimates: [], predictors: [], connectedBenchmarks: 0 } },
    },
  };
  const indexedSnapshot = snapshotOf(payload, { timeline: index });
  const indexed = await store.publish(checkpoint, indexedSnapshot, await store.current());
  assert.deepEqual(
    await store.restore(indexed.manifest, join(workspace, "index.sqlite")),
    indexedSnapshot,
  );
  const indexObject = objects.get(
    `public-bucket/${snapshotObject(indexed.manifest.version, "intelligence-index")}`,
  )!;
  const encodedIndex = JSON.parse(gunzipSync(indexObject.bytes).toString());
  assert.equal(encodedIndex.scale.models, undefined);
  clock += 31_000;
  const readsBefore = payloadReads;
  assert.equal("timeline" in (await readDisplayPayload()), false);
  assert.equal(
    payloadReads,
    readsBefore + 1,
    "Leaderboard reads must fetch only the small dashboard artifact",
  );
  const [indexRead, concurrentIndex] = await Promise.all([
    readTimelineDataset(),
    readTimelineDataset(),
  ]);
  assert.equal(indexRead, concurrentIndex);
  assert.deepEqual(indexRead, index);
  assert.equal(
    payloadReads,
    readsBefore + 2,
    "Concurrent historical reads must share one index download",
  );
  const indexResponse = await indexGET(new Request("http://localhost/api/timeline"));
  const { scale: _graph, ...displayIndex } = index;
  assert.deepEqual(
    JSON.parse(gunzipSync(Buffer.from(await indexResponse.arrayBuffer())).toString()),
    displayIndex,
  );
  const indexTag = indexResponse.headers.get("etag")!;
  for (const validator of [indexTag, `W/${indexTag}`, `"other", ${indexTag}`, "*"]) {
    const unchanged = await indexGET(
      new Request("http://localhost/api/timeline", { headers: { "If-None-Match": validator } }),
    );
    assert.equal(unchanged.status, 304);
    assert.equal(await unchanged.text(), "");
  }
  assert.equal(payloadReads, readsBefore + 2);
  await store.publish(
    checkpoint,
    { ...indexedSnapshot, payload: { ...payload, fetched_at_epoch_seconds: 800 } },
    await store.current(),
  );
  clock += 31_000;
  assert.equal(
    await readTimelineDataset(),
    indexRead,
    "A new snapshot with the same index checksum reuses the parsed index",
  );
  assert.equal(
    payloadReads,
    readsBefore + 2,
    "Source-only refreshes must not redownload unchanged index history",
  );
  const intactIndex = indexObject.bytes;
  indexObject.bytes = Buffer.from("corrupt index");
  await assert.rejects(
    store.restore(indexed.manifest, join(workspace, "corrupt-index.sqlite")),
    /checksum/,
  );
  indexObject.bytes = intactIndex;

  const sourceOnly = (await store.current()).manifest!;
  const changeHistory = [
    {
      model_id: "test/model",
      reasoning_effort: null,
      updates: [
        {
          refresh_id: 800,
          dimension: "value" as const,
          score_before: 40,
          score_after: 42,
          score_delta: 2,
          rank_before: 3,
          rank_after: 2,
          confidence_before: 80,
          confidence_after: 80,
          causes: [],
          rank_drivers: [],
          entry: null,
          methodology_changed: false,
          scoring_changes: [],
          scores: [],
          inputs: [],
        },
      ],
    },
  ];
  const historied = await store.publish(
    checkpoint,
    { ...indexedSnapshot, payload: { ...payload, fetched_at_epoch_seconds: 800 }, changeHistory },
    await store.current(),
  );
  assert.equal(
    historied.manifest.data_sha256,
    sourceOnly.data_sha256,
    "A change log alone never creates a data version",
  );
  assert.deepEqual(
    (await store.restore(historied.manifest, join(workspace, "history.sqlite"))).changeHistory,
    changeHistory,
  );
  clock += 31_000;
  assert.deepEqual(await readChangeHistory(), changeHistory);
  const changesResponse = await changesGET(
    new Request("http://localhost/api/llm-stats/changes?model=test/model"),
  );
  assert.deepEqual((await changesResponse.json()).updates, changeHistory[0]!.updates);
  const { change_history_sha256: _history, ...beforeChangeHistory } = historied.manifest;
  assert.equal(
    parseSnapshotManifest(beforeChangeHistory).change_history_sha256,
    null,
    "Manifests published before change history read as having none",
  );

  const ranking = {
    ranked_at: "2026-10-19T05:00:00Z",
    indexes: {
      tmb: [[{ model_id: "test/model" }, { model_id: "test/other", relation: ">" as const }]],
      slop: [],
    },
    research: { sources: ["Full retained research"], decision: { confidence: 0.8 } },
  };
  const rankedSnapshot = {
    ...indexedSnapshot,
    payload: { ...payload, fetched_at_epoch_seconds: 800 },
    communityRankings: [ranking],
  };
  assert.notEqual(snapshotDataHash(indexedSnapshot), snapshotDataHash(rankedSnapshot));
  const reverseRanking = structuredClone(rankedSnapshot);
  reverseRanking.communityRankings[0]!.indexes.tmb[0]![0]!.model_id = "test/other";
  reverseRanking.communityRankings[0]!.indexes.tmb[0]![1]!.model_id = "test/model";
  assert.notEqual(
    snapshotDataHash(rankedSnapshot),
    snapshotDataHash(reverseRanking),
    "The order of models in a ranking chain changes its meaning and recovery identity",
  );
  const revisedResearch = structuredClone(rankedSnapshot);
  revisedResearch.communityRankings[0]!.research.decision.confidence = 0.9;
  assert.notEqual(snapshotDataHash(rankedSnapshot), snapshotDataHash(revisedResearch));
  const beforeRanking = (await store.current()).manifest!;
  const ranked = await store.publish(checkpoint, rankedSnapshot, await store.current());
  assert.equal(ranked.manifest.previous[0]!.version, beforeRanking.version);
  assert.ok(ranked.manifest.community_rankings_sha256);
  assert.equal(ranked.manifest.payload_sha256, beforeRanking.payload_sha256);
  assert.deepEqual(
    await store.restore(ranked.manifest, join(workspace, "community.sqlite")),
    rankedSnapshot,
  );
  const rankingObject = objects.get(
    `public-bucket/${snapshotObject(ranked.manifest.version, "community-rankings")}`,
  )!;
  assert.deepEqual(JSON.parse(gunzipSync(rankingObject.bytes).toString()), [ranking]);
  const leaderboardObject = objects.get(
    `public-bucket/${snapshotObject(ranked.manifest.version, "payload")}`,
  )!;
  assert.equal(
    JSON.parse(gunzipSync(leaderboardObject.bytes).toString()).community_rankings,
    undefined,
  );
  const intactRanking = rankingObject.bytes;
  rankingObject.bytes = Buffer.from("corrupt ranking history");
  await assert.rejects(
    store.restore(ranked.manifest, join(workspace, "corrupt-community.sqlite")),
    /checksum/,
  );
  rankingObject.bytes = intactRanking;
  const laterRanked = await store.publish(
    checkpoint,
    {
      ...rankedSnapshot,
      communityRankings: [ranking, { ...ranking, ranked_at: "2026-10-20T05:00:00Z" }],
    },
    await store.current(),
  );
  assert.equal(laterRanked.manifest.previous[0]!.version, ranked.manifest.version);
  assert.equal(rankingObject.metadata.customTime, undefined);
  const rankingRollback = await store.rollback(
    ranked.manifest.version,
    join(workspace, "community-rollback.sqlite"),
  );
  assert.equal(rankingRollback.manifest.data_sha256, ranked.manifest.data_sha256);
  assert.deepEqual(
    (
      await store.restore(
        rankingRollback.manifest,
        join(workspace, "restored-community-rollback.sqlite"),
      )
    ).communityRankings,
    [ranking],
  );
  const artifactsBeforeFailure = new Set(objects.keys());
  failUpload = true;
  await assert.rejects(
    store.publish(checkpoint, rankedSnapshot, await store.current()),
    /publication failed/,
  );
  failUpload = false;
  const failedRankingArtifacts = [...objects.entries()].filter(
    ([key]) => !artifactsBeforeFailure.has(key) && key.endsWith("/community-rankings.json.gz"),
  );
  assert.equal(failedRankingArtifacts.length, 1);
  assert.ok(failedRankingArtifacts[0]![1].metadata.customTime);
  const rollbackRankingObject = objects.get(
    `public-bucket/${snapshotObject(rankingRollback.manifest.version, "community-rankings")}`,
  )!;
  for (const score of [41, 42, 43, 44]) {
    await store.publish(checkpoint, snapshotOf(dataVersion(score)), await store.current());
  }
  assert.ok(
    rollbackRankingObject.metadata.customTime,
    "Evicted ranking history becomes eligible for cleanup with its checkpoint",
  );

  process.chdir(workspace);
  process.env.MODEL_ATLAS_LOCAL_DATABASE = "1";
  const localPath = resolve(".cache/database.sqlite");
  const localDb = await openDatabase(localPath);
  try {
    localDb.exec(
      "INSERT INTO snapshot_metadata (updated_at_epoch_seconds) VALUES (100); PRAGMA wal_checkpoint(TRUNCATE); PRAGMA wal_autocheckpoint = 0",
    );
    const localRead = await readDisplayPayload();
    assert.equal(localRead.fetched_at_epoch_seconds, 100);
    const walPath = `${localPath}-wal`;
    await chmod(walPath, (await stat(walPath)).mode ^ 0o040);
    assert.equal(
      await readDisplayPayload(),
      localRead,
      "WAL permission changes without a commit reuse the parsed display payload",
    );
    localDb.exec("UPDATE snapshot_metadata SET updated_at_epoch_seconds = 101");
    const committed = await readDisplayPayload();
    assert.equal(committed.fetched_at_epoch_seconds, 101, "WAL commits invalidate local reads");
    localDb.exec("BEGIN; UPDATE snapshot_metadata SET updated_at_epoch_seconds = 102");
    assert.equal((await readDisplayPayload()).fetched_at_epoch_seconds, 101);
    localDb.exec("ROLLBACK; PRAGMA wal_checkpoint(TRUNCATE)");
    assert.deepEqual(await readDisplayPayload(), committed);
  } finally {
    localDb.close();
  }
  const replacement = await openDatabase(`${localPath}.replacement`);
  replacement.exec("INSERT INTO snapshot_metadata (updated_at_epoch_seconds) VALUES (103)");
  replacement.close();
  await rename(`${localPath}.replacement`, localPath);
  assert.equal(
    (await readDisplayPayload()).fetched_at_epoch_seconds,
    103,
    "Atomic checkpoint replacement invalidates the previous inode's cached payload",
  );
  await rm(localPath);
  await assert.rejects(readDisplayPayload(), /ENOENT/);

  console.log("Snapshot publication, recovery, concurrency, and read caching checks passed");
} finally {
  process.chdir(originalCwd);
  globalThis.fetch = originalFetch;
  Date.now = originalNow;
  if (originalBucket === undefined) delete process.env.MODEL_ATLAS_SNAPSHOT_BUCKET;
  else process.env.MODEL_ATLAS_SNAPSHOT_BUCKET = originalBucket;
  for (const [key, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  await rm(workspace, { recursive: true, force: true });
}
