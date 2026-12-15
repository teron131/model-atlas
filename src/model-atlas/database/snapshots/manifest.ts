/** One manifest binds the leaderboard, Intelligence Index, community history, and change history to their authoritative SQLite checkpoint. */

import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";

import { type CommunityRanking, parseCommunityRanking } from "../../community/rankings";
import { asRecord, stableJson } from "../../runtime";
import { isModelAtlasPayload } from "../../stats/payload/validation";
import type { ModelAtlasPayload, ModelAtlasVariantChanges } from "../../stats/types";
import { type HistoricalDataset, unpackTimelineDataset } from "../../timeline/schemas";

type SnapshotArtifacts = {
  version: string;
  fetched_at_epoch_seconds: number;
  payload_sha256: string;
  checkpoint_sha256: string;
  intelligence_index_sha256: string | null;
  community_rankings_sha256: string | null;
  change_history_sha256: string | null;
};

export type SnapshotVersion = SnapshotArtifacts & { data_sha256: string };
export type SnapshotManifest = SnapshotVersion & { previous: SnapshotVersion[] };

/** A checkpoint's published data: the leaderboard payload and the Intelligence Index, community history, and change history published beside it as separate artifacts. */
export type SnapshotData = {
  payload: ModelAtlasPayload;
  timeline: HistoricalDataset | null;
  communityRankings: CommunityRanking[];
  changeHistory: ModelAtlasVariantChanges[];
};

export const SNAPSHOT_MANIFEST_OBJECT = "current.json";
const RECOVERY_VERSION_COUNT = 3;
const decompress = promisify(gunzip);

export function publicSnapshotBucket(): string {
  const bucket = process.env.MODEL_ATLAS_SNAPSHOT_BUCKET;
  // A GCS bucket name in lowercase: model-atlas-snapshots passes, Model_Atlas does not.
  if (!bucket || !/^[a-z0-9][a-z0-9._-]+[a-z0-9]$/.test(bucket)) {
    throw new Error("MODEL_ATLAS_SNAPSHOT_BUCKET must name the public GCS snapshot bucket");
  }
  return bucket;
}

export type PublicSnapshotArtifact = {
  version: string;
  kind: "payload" | "intelligence-index" | "community-rankings" | "change-history";
  hash: string;
};

/** A missing digest means the publisher wrote no file for this version. */
export function publicSnapshotArtifacts(snapshot: SnapshotVersion) {
  const artifact = (kind: PublicSnapshotArtifact["kind"], hash: string) => ({
    version: snapshot.version,
    kind,
    hash,
  });
  const optional = (kind: PublicSnapshotArtifact["kind"], hash: string | null) =>
    hash == null ? null : artifact(kind, hash);
  return {
    payload: artifact("payload", snapshot.payload_sha256),
    timeline: optional("intelligence-index", snapshot.intelligence_index_sha256),
    communityRankings: optional("community-rankings", snapshot.community_rankings_sha256),
    changeHistory: optional("change-history", snapshot.change_history_sha256),
  };
}

/** Only the private checkpoint uses SQLite: (V, checkpoint) → snapshots/V/database.sqlite.gz, (V, payload) → snapshots/V/payload.json.gz. */
export function snapshotObject(
  version: string,
  kind: PublicSnapshotArtifact["kind"] | "checkpoint",
): string {
  const name = kind === "checkpoint" ? "database.sqlite.gz" : `${kind}.json.gz`;
  return `snapshots/${version}/${name}`;
}

export function snapshotUrl(bucket: string, object: string): string {
  return `https://storage.googleapis.com/${encodeURIComponent(bucket)}/${object}`;
}

/** Validate immutable artifact references, including during the explicit manifest migration. */
export function parseSnapshotArtifacts(value: unknown): SnapshotArtifacts {
  const manifest = value as Partial<SnapshotArtifacts> | null;
  if (
    !manifest ||
    typeof manifest.version !== "string" ||
    // Versions are lowercase UUIDs, such as 0b6f6c1e-5d1a-4c3e-9f7a-2b8d4e6a1c90.
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(manifest.version) ||
    !Number.isSafeInteger(manifest.fetched_at_epoch_seconds) ||
    (manifest.fetched_at_epoch_seconds ?? 0) <= 0 ||
    !isHash(manifest.payload_sha256) ||
    !isHash(manifest.checkpoint_sha256) ||
    (manifest.intelligence_index_sha256 !== null && !isHash(manifest.intelligence_index_sha256)) ||
    (manifest.community_rankings_sha256 !== null && !isHash(manifest.community_rankings_sha256)) ||
    (manifest.change_history_sha256 != null && !isHash(manifest.change_history_sha256))
  ) {
    throw new Error("GCS contains an invalid snapshot manifest");
  }
  return {
    version: manifest.version,
    fetched_at_epoch_seconds: manifest.fetched_at_epoch_seconds!,
    payload_sha256: manifest.payload_sha256,
    checkpoint_sha256: manifest.checkpoint_sha256,
    intelligence_index_sha256: manifest.intelligence_index_sha256,
    community_rankings_sha256: manifest.community_rankings_sha256,
    // Versions published before change history have no such artifact.
    change_history_sha256: manifest.change_history_sha256 ?? null,
  };
}

/** A recovery manifest holds at most three predecessors, all distinct from each other and the current data. */
export function parseSnapshotManifest(value: unknown): SnapshotManifest {
  const manifest = asRecord(value);
  if (!Array.isArray(manifest.previous) || manifest.previous.length > RECOVERY_VERSION_COUNT) {
    throw new Error(
      "GCS contains an invalid recovery manifest; older stores require --migrate-retention",
    );
  }
  const versions = [manifest, ...manifest.previous].map((entry) => {
    const artifacts = parseSnapshotArtifacts(entry);
    const hash = asRecord(entry).data_sha256;
    if (!isHash(hash)) {
      throw new Error("GCS contains an invalid snapshot data fingerprint");
    }
    return { ...artifacts, data_sha256: hash };
  });
  if (
    new Set(versions.map((entry) => entry.version)).size !== versions.length ||
    new Set(versions.map((entry) => entry.data_sha256)).size !== versions.length
  ) {
    throw new Error("GCS recovery versions must contain distinct data and artifact references");
  }
  return { ...versions[0]!, previous: versions.slice(1) };
}

export function snapshotVersions(manifest: SnapshotManifest): SnapshotVersion[] {
  const { previous, ...current } = manifest;
  return [current, ...previous];
}

/** Keep the newest representative of each prior data state, without spending a slot on refreshed or returning content. */
export function retainedSnapshotVersions(
  manifest: SnapshotManifest | null,
  dataHash: string,
): SnapshotVersion[] {
  if (!manifest) return [];
  return snapshotVersions(manifest)
    .filter((entry) => entry.data_sha256 !== dataHash)
    .slice(0, RECOVERY_VERSION_COUNT);
}

/** Fingerprint benchmark values and ordered community history; benchmark freshness, change logs, artwork, and collection ordering do not create versions. */
export function snapshotDataHash({
  payload,
  timeline,
  communityRankings,
}: Omit<SnapshotData, "changeHistory">): string {
  const data = {
    models: payload.models.map(
      ({
        logo: _logo,
        latest_change: _change,
        recent_changes: _recent,
        benchmark_dates: _dates,
        ...model
      }) => model,
    ),
    benchmark_observations: payload.benchmark_observations ?? {},
    ...(timeline
      ? {
          capability_scale: timeline.scale,
          capability_anchors: timeline.displayAnchors,
        }
      : {}),
  };
  return createHash("sha256")
    .update(JSON.stringify(canonicalSnapshotData(data)))
    .update(communityRankings.length ? stableJson(communityRankings) : "")
    .digest("hex");
}

/** The persisted fingerprint sorts object keys and treats each array as a sorted list of JSON strings, including nested arrays. */
function canonicalSnapshotData(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => JSON.stringify(canonicalSnapshotData(entry)) ?? "null").sort();
  }
  if (value != null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== "observed_at")
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, canonicalSnapshotData(entry)]),
    );
  }
  return value;
}

export function artifactSha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function isHash(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

/** Verify the compressed artifact before decompression; corrupt snapshots never replace a cached good version. */
export async function decodeSnapshotBytes(bytes: Buffer, expectedHash: string): Promise<Buffer> {
  if (artifactSha256(bytes) !== expectedHash) {
    throw new Error("GCS snapshot checksum mismatch");
  }
  return decompress(bytes);
}

/** Runtime readers verify artifact bytes and timestamps; checkpoint recovery additionally verifies the combined data fingerprint. */
export async function decodeSnapshotPayload(
  bytes: Buffer,
  manifest: SnapshotVersion,
): Promise<ModelAtlasPayload> {
  const payload = parseSnapshotPayload(await decodeSnapshotBytes(bytes, manifest.payload_sha256));
  if (payload.fetched_at_epoch_seconds !== manifest.fetched_at_epoch_seconds) {
    throw new Error("GCS snapshot timestamp does not match its manifest");
  }
  return payload;
}

/** The index is fetched independently of the leaderboard and retains its own verified immutable artifact. */
export async function decodeIntelligenceIndex(
  bytes: Buffer,
  expectedHash: string,
): Promise<HistoricalDataset> {
  const data = JSON.parse((await decodeSnapshotBytes(bytes, expectedHash)).toString("utf8"));
  if (
    !data ||
    !Array.isArray(data.models) ||
    !Array.isArray(data.observations) ||
    !data.scale ||
    !data.displayAnchors ||
    !data.prepared?.calibrations?.intelligence
  )
    throw new Error("GCS contains an invalid Intelligence Index");
  return unpackTimelineDataset(data);
}

/** Change history is fetched only when a model's history is opened, so it keeps its own verified artifact. */
export async function decodeChangeHistory(
  bytes: Buffer,
  expectedHash: string,
): Promise<ModelAtlasVariantChanges[]> {
  const value: unknown = JSON.parse(
    (await decodeSnapshotBytes(bytes, expectedHash)).toString("utf8"),
  );
  if (
    !Array.isArray(value) ||
    !value.every(
      (variant) => typeof variant?.model_id === "string" && Array.isArray(variant.updates),
    )
  )
    throw new Error("GCS contains an invalid change history");
  return value;
}

export function parseSnapshotPayload(json: string | Buffer): ModelAtlasPayload {
  const payload: unknown = JSON.parse(json.toString());
  if (!isModelAtlasPayload(payload) || !Number.isSafeInteger(payload.fetched_at_epoch_seconds)) {
    throw new Error("GCS contains an invalid snapshot payload");
  }
  return payload;
}

/** Ranking history is derived from SQLite and bound to the same manifest as the benchmark scores. */
export async function decodeCommunityRankings(
  bytes: Buffer,
  expectedHash: string,
): Promise<CommunityRanking[]> {
  const value: unknown = JSON.parse(
    (await decodeSnapshotBytes(bytes, expectedHash)).toString("utf8"),
  );
  if (!Array.isArray(value)) throw new Error("GCS contains invalid community ranking history");
  const records = value.map((entry) => {
    const { ranking, errors } = parseCommunityRanking(entry);
    if (!ranking)
      throw new Error(`GCS contains an invalid community ranking: ${errors.join("; ")}`);
    return ranking;
  });
  if (
    records.some((record, index) => index > 0 && record.ranked_at <= records[index - 1]!.ranked_at)
  ) {
    throw new Error("GCS community ranking history is not in unique chronological order");
  }
  return records;
}
