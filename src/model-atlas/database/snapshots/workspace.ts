/** Isolate checkpoint files for publication, rollback and community ranking writes, including failed runs. */

import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";

export async function withCheckpointWorkspace<T>(
  run: (databasePath: string) => Promise<T>,
): Promise<T> {
  const cacheRoot = resolve(".cache");
  await mkdir(cacheRoot, { recursive: true });
  const workspace = await mkdtemp(join(cacheRoot, "snapshot-publication-"));
  try {
    return await run(join(workspace, "database.sqlite"));
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}
