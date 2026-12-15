/** Derive the rows a refresh will publish and commit them together, replacing current evidence but retaining recent changes. */

import type { DatabaseSync } from "node:sqlite";

import { BENCHMARK_VERSION_BASELINE_DATE, STAGE_CONFIG } from "../config";
import { deriveModelStats } from "../pipeline/derivation";
import { asNonEmptyString, nowEpochSeconds } from "../runtime";
import {
  insertArtificialAnalysisBenchmarkResourceRawRows,
  insertArtificialAnalysisRawModels,
} from "../sources/artificial-analysis/write";
import { sourceDataFromSnapshots } from "../sources/assembly";
import { BENCHMARK_RAW_WRITERS } from "../sources/benchmarks";
import { insertModelsDevRawModels } from "../sources/models-dev/write";
import type { OpenRouterSnapshot } from "../sources/openrouter/snapshot";
import { insertOpenRouterRawRows } from "../sources/openrouter/write";
import type { RawSourceName } from "../sources/registry";
import {
  buildSourceHealth,
  insertSourceHealth,
  insertSourceQuarantines,
} from "../sources/snapshots/health";
import type {
  ModelAtlasSourceHealth,
  RawSourceCacheStatus,
  SourceSnapshots,
} from "../sources/types";
import type { DatabaseWriter } from "../sqlite-utils";
import {
  buildRefreshChanges,
  type ChangeLogEntries,
  scoringMethodologyJson,
} from "../stats/payload/changes";
import { buildCurrentModelAtlasMetadata } from "../stats/payload/metadata";
import {
  preserveHighSignalSnapshotModels,
  SNAPSHOT_PRESERVATION_VERSION,
} from "../stats/payload/snapshot-preservation";
import type { ModelAtlasMetadata, ModelAtlasModel, ModelAtlasPayload } from "../stats/types";
import type { CapabilityState } from "../timeline/capability";
import { writeCapabilityState } from "./capability-state";
import { appendChangeLog } from "./change-log";
import { buildDebugTraceRows, type DebugTraceRow, insertDebugTraceRows } from "./debug-trace";
import {
  insertModelBenchmarkEstimates,
  insertModelBenchmarks,
  insertModels,
  insertModelTaskEstimates,
  insertModelTaskMetrics,
} from "./model-rows";
import { runInTransaction } from "./schema";
import { SNAPSHOT_TABLES, type SnapshotTableName } from "./tables";

type DatabaseSnapshotRows = {
  capabilityState?: CapabilityState;
  snapshots: SourceSnapshots;
  openRouterRawPayload: OpenRouterSnapshot["rawPayload"];
  finalModelRows: readonly ModelAtlasModel[];
  debugTraceRows: readonly DebugTraceRow[];
  sourceHealth: ModelAtlasSourceHealth;
  benchmarkUpdateHealth: ModelAtlasMetadata["benchmark_update_health"];
  benchmarkVersions: ModelAtlasMetadata["benchmark_versions"];
  scoringMethodology: string;
  changes: ChangeLogEntries;
};

type DerivedDatabaseSnapshot = {
  rows: DatabaseSnapshotRows;
  sourceCacheStatuses: Record<RawSourceName, RawSourceCacheStatus>;
};

type SnapshotWriter = {
  table: SnapshotTableName;
  write: (db: DatabaseWriter, rows: DatabaseSnapshotRows) => void;
};

const SNAPSHOT_REPLACE_WRITERS = [
  {
    table: SNAPSHOT_TABLES.artificial_analysis,
    write: (db, rows) => insertArtificialAnalysisRawModels(db, rows.snapshots),
  },
  {
    table: SNAPSHOT_TABLES.artificial_analysis_benchmark_resources,
    write: (db, rows) => insertArtificialAnalysisBenchmarkResourceRawRows(db, rows.snapshots),
  },
  {
    table: SNAPSHOT_TABLES.models_dev,
    write: (db, rows) => insertModelsDevRawModels(db, rows.snapshots),
  },
  {
    table: SNAPSHOT_TABLES.openrouter,
    write: (db, rows) => insertOpenRouterRawRows(db, rows.openRouterRawPayload),
  },
  ...BENCHMARK_RAW_WRITERS.map(({ table, write }) => ({
    table,
    write: (db: DatabaseWriter, rows: DatabaseSnapshotRows) => write(db, rows.snapshots),
  })),
  {
    table: SNAPSHOT_TABLES.source_quarantines,
    write: (db, rows) => insertSourceQuarantines(db, rows.snapshots),
  },
  {
    table: SNAPSHOT_TABLES.source_health,
    write: (db, rows) => insertSourceHealth(db, rows.sourceHealth),
  },
  {
    table: SNAPSHOT_TABLES.models,
    write: (db, rows) => insertModels(db, rows.finalModelRows),
  },
  {
    table: SNAPSHOT_TABLES.model_benchmarks,
    write: (db, rows) => insertModelBenchmarks(db, rows.finalModelRows),
  },
  {
    table: SNAPSHOT_TABLES.model_task_metrics,
    write: (db, rows) => insertModelTaskMetrics(db, rows.finalModelRows),
  },
  {
    table: SNAPSHOT_TABLES.model_task_estimates,
    write: (db, rows) => insertModelTaskEstimates(db, rows.finalModelRows),
  },
  {
    table: SNAPSHOT_TABLES.model_benchmark_estimates,
    write: (db, rows) => insertModelBenchmarkEstimates(db, rows.finalModelRows),
  },
  {
    table: SNAPSHOT_TABLES.model_match_debug,
    write: (db, rows) => insertDebugTraceRows(db, rows.debugTraceRows),
  },
] satisfies readonly SnapshotWriter[];

type DatabaseSnapshotVersioning = {
  capabilityState: CapabilityState | null;
  previousPayload: ModelAtlasPayload | null;
  previousScoringMethodology: string | null;
  previousRefreshId: number | null;
  replaceSourceRows?: boolean;
};

/** Load OpenRouter only for eligible models, then compare the preserved results with the last published rows. */
export async function deriveDatabaseSnapshot(
  startedAtEpochSeconds: number,
  snapshots: SourceSnapshots,
  sourceCacheStatuses: Record<RawSourceName, RawSourceCacheStatus>,
  loadOpenRouter: (modelIds: string[]) => Promise<OpenRouterSnapshot>,
  versioning: DatabaseSnapshotVersioning,
): Promise<DerivedDatabaseSnapshot> {
  // Evidence uses the UTC day of the same instant Timeline publishes: 2026-01-02T23:30:00.000Z → 2026-01-02.
  const observedAt = new Date(startedAtEpochSeconds * 1000).toISOString();
  const sourceData = sourceDataFromSnapshots(snapshots);
  const {
    capabilityState,
    matchDiagnostics,
    models: derivedModels,
    benchmarkRows,
    openRouterLoad,
  } = await deriveModelStats(sourceData, {
    loadOpenRouter,
    refresh: {
      capabilityState: versioning.capabilityState,
      previousModels: versioning.previousPayload?.models,
      baselineDate: BENCHMARK_VERSION_BASELINE_DATE,
      observedDate: observedAt.slice(0, 10),
      observedAt,
    },
  });
  const preservedModels = versioning.replaceSourceRows
    ? derivedModels
    : preserveHighSignalSnapshotModels(
        derivedModels,
        versioning.previousPayload,
        STAGE_CONFIG.snapshotPreservation,
        STAGE_CONFIG.scoring,
      );
  const debugTraceRows = buildDebugTraceRows(
    snapshots,
    openRouterLoad.rawPayload,
    matchDiagnostics,
    STAGE_CONFIG.matcher,
  );
  const finalSourceCacheStatuses = {
    ...sourceCacheStatuses,
    openrouter: openRouterLoad.cacheStatus,
  };
  const sourceHealth = buildSourceHealth({
    generatedAtEpochSeconds: startedAtEpochSeconds,
    sourceCacheStatuses: finalSourceCacheStatuses,
    sourceRowStates: snapshots.sourceRowStates,
  });
  // The refresh audit and benchmark health describe the published rows, so both follow snapshot preservation.
  const metadata = buildCurrentModelAtlasMetadata({
    models: preservedModels,
    sourceRowsByKey: benchmarkRows,
    healthRefresh: {
      atEpochSeconds: startedAtEpochSeconds,
      previous: versioning.previousPayload?.metadata?.benchmark_update_health,
      sourceHealth,
    },
  });
  const { models: finalModelRows, ...changes } = buildRefreshChanges(
    startedAtEpochSeconds,
    versioning.previousRefreshId,
    versioning.previousPayload,
    versioning.previousScoringMethodology,
    preservedModels,
    metadata,
  );
  const rows: DatabaseSnapshotRows = {
    capabilityState,
    snapshots,
    openRouterRawPayload: openRouterLoad.rawPayload,
    finalModelRows,
    debugTraceRows,
    sourceHealth,
    benchmarkUpdateHealth: metadata.benchmark_update_health,
    benchmarkVersions: metadata.benchmark_versions,
    scoringMethodology: scoringMethodologyJson(metadata.scoring),
    changes,
  };
  return {
    rows,
    sourceCacheStatuses: finalSourceCacheStatuses,
  };
}

/** Commit the model rows, history and capability scale together so readers cannot see scores against a different scale. */
export function writeCheckpoint(db: DatabaseSync, rows: DatabaseSnapshotRows): void {
  runInTransaction(db, () => {
    replaceSnapshot(db, rows);
    appendChangeLog(db, rows.changes);
    db.prepare(
      "INSERT INTO snapshot_metadata (updated_at_epoch_seconds, snapshot_preservation_version, benchmark_update_health_json, benchmark_versions_json, scoring_methodology_json) VALUES (?, ?, ?, ?, ?)",
    ).run(
      nowEpochSeconds(),
      SNAPSHOT_PRESERVATION_VERSION,
      rows.benchmarkUpdateHealth == null ? null : JSON.stringify(rows.benchmarkUpdateHealth),
      rows.benchmarkVersions == null ? null : JSON.stringify(rows.benchmarkVersions),
      rows.scoringMethodology,
    );
    if (rows.capabilityState) writeCapabilityState(db, rows.capabilityState);
  });
}

function replaceSnapshot(db: DatabaseWriter, rows: DatabaseSnapshotRows): void {
  for (const { table } of SNAPSHOT_REPLACE_WRITERS) {
    db.prepare(`DELETE FROM ${table}`).run();
  }
  db.prepare("DELETE FROM snapshot_metadata").run();
  for (const { write } of SNAPSHOT_REPLACE_WRITERS) {
    write(db, rows);
  }
}

/** The scoring fingerprint the last refresh wrote; null for a new checkpoint or one written before the fingerprint was stored. */
export function readScoringMethodology(db: DatabaseSync): string | null {
  const row = db.prepare("SELECT scoring_methodology_json FROM snapshot_metadata LIMIT 1").get();
  return asNonEmptyString(row?.scoring_methodology_json);
}
