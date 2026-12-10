/**
 * Complete model datasets from Artificial Analysis public pages: a model page's dataset manifest, and an evaluation's per-model JSON endpoint.
 *
 * Page source: https://artificialanalysis.ai
 */

import { createDecipheriv, createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";

import { asNonEmptyString, asRecord, type JsonObject } from "../../runtime";
import { extractNextFlightCorpus } from "../parsing";
import { fetchSource, fetchSourceJson, fetchSourceText } from "../request-scheduler";

type ArtificialAnalysisPage = {
  title: string | null;
  models: JsonObject[];
};

export function artificialAnalysisPageTitle(html: string): string | null {
  return /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? null;
}

/** Read an evaluation's complete model records, one per model variant, from the JSON endpoint its page loads; the page carries no records of its own. */
export async function getArtificialAnalysisEvaluationModels(
  pageUrl: string,
  evaluationSlug: string,
): Promise<JsonObject[]> {
  const models = await fetchSourceJson(
    new URL(`/api/evaluations/${evaluationSlug}/models`, pageUrl),
  );
  if (!Array.isArray(models) || models.length === 0) {
    throw new Error("Missing complete Artificial Analysis model dataset");
  }
  return models.map(asRecord);
}

/** Read a model page's title and complete model dataset through its manifest, never the limited preview or a provider-inference table. */
export async function getArtificialAnalysisPage(url: string): Promise<ArtificialAnalysisPage> {
  const html = await fetchSourceText(url);
  const title = artificialAnalysisPageTitle(html);
  const corpus = extractNextFlightCorpus(html);
  // A manifest is a flat object: `"manifest":{"path":"/api/data/abc.bin","key":"00ff"}` → `{"path":"/api/data/abc.bin","key":"00ff"}`.
  const manifests = [...corpus.matchAll(/"manifest":(\{[^}]+\})/g)];
  for (const match of manifests) {
    const manifest = asRecord(JSON.parse(match[1]!));
    const path = asNonEmptyString(manifest.path);
    if (path == null) throw new Error("Missing Artificial Analysis page-data path");
    const dataUrl = new URL(path, url);
    if (dataUrl.origin !== new URL(url).origin)
      throw new Error("Unexpected Artificial Analysis page-data origin");
    const data = await fetchSource(dataUrl, {}, async (response) => {
      if (!response.ok) throw new Error(`Artificial Analysis page data failed: ${response.status}`);
      // A keyed manifest serves gzipped JSON sealed with AES-256-GCM: the hex `key` is the key, the nonce is the first 12 bytes of its SHA-256, and the last 16 bytes of the body are the auth tag.
      if (typeof manifest.key !== "string") return response.json();
      const encrypted = Buffer.from(await response.arrayBuffer());
      const key = Buffer.from(manifest.key, "hex");
      const iv = createHash("sha256").update(key).digest().subarray(0, 12);
      const decipher = createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(encrypted.subarray(-16));
      return JSON.parse(
        gunzipSync(
          Buffer.concat([decipher.update(encrypted.subarray(0, -16)), decipher.final()]),
        ).toString(),
      );
    });
    const models = asRecord(data).models;
    if (Array.isArray(models) && models.length > 0) return { title, models: models.map(asRecord) };
  }
  throw new Error("Missing complete Artificial Analysis model dataset");
}
