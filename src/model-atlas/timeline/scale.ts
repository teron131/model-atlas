/** Prepare each timeline release from observed calibration evidence, appending benchmark units without rebasing the initial cross-era coordinate. */

import { createHash } from "node:crypto";

import { stableJson } from "../runtime";
import { isInformativeValue } from "./benchmark-evidence";
import {
  extendTimelineGraph,
  fitTimelineLink,
  timelineLinkId,
  timelineNativeValue,
} from "./linking";
import { resolveHistoricalModelIdentities } from "./model-identity";
import {
  hasUnresolvedVersion,
  type HistoricalDataset,
  type HistoricalObservation,
  isReferenceBenchmark,
  type TimelineCapability,
  type TimelineLink,
  type TimelineParameters,
  type TimelineScale,
  validateTimelineParameters,
} from "./schemas";

// Reference evidence support is an admission rule for fitting, not a probability or a multiplier on capability.
const MINIMUM_REFERENCE_EVIDENCE_SUPPORT = 0.6;

/** Reuse published seed scores and calibration nodes, retaining retired observations so a later benchmark can connect through intermediate generations. */
export function prepareTimelineRelease(
  incoming: HistoricalDataset,
  parameters: TimelineParameters,
  previous: TimelineScale | undefined = incoming.scale,
): HistoricalDataset {
  validateTimelineParameters(parameters);
  if (
    previous &&
    (previous.minimumReferenceConfidence !== MINIMUM_REFERENCE_EVIDENCE_SUPPORT ||
      stableJson(previous.parameters) !== stableJson(parameters))
  )
    throw new Error(
      "The saved calibration uses a different fit policy; use a separate scale file for a new experiment.",
    );
  const reference = previous?.reference ?? incoming.reference;
  const rootBenchmarkIds = previous?.rootBenchmarkIds ?? incoming.rootBenchmarkIds;
  const roots = new Set(Object.values(rootBenchmarkIds));
  const incomingRoots = new Set(incoming.benchmarks.filter(isReferenceBenchmark).map((b) => b.id));
  const models = new Map((previous?.models ?? []).map((m) => [m.id, { ...m, current: false }]));
  for (const model of incoming.models) models.set(model.id, model);
  const benchmarks = new Map((previous?.benchmarks ?? []).map((b) => [b.id, b]));
  for (const definition of incoming.benchmarks) {
    if (previous && incomingRoots.has(definition.id)) continue;
    const existing = benchmarks.get(definition.id);
    if (
      existing &&
      (existing.key !== definition.key ||
        existing.scale !== definition.scale ||
        existing.logFloor !== definition.logFloor ||
        existing.normalization !== definition.normalization ||
        existing.kind !== definition.kind)
    )
      throw new Error(
        `Benchmark ${definition.id} changed its measurement definition; give the changed version a distinct identity.`,
      );
    benchmarks.set(definition.id, definition);
  }
  const observations = new Map<string, HistoricalObservation>();
  for (const observation of previous?.observations ?? [])
    observations.set(observationKey(observation), observation);
  for (const observation of incoming.observations) {
    if (previous && incomingRoots.has(observation.benchmarkId)) continue;
    const key = observationKey(observation);
    const existing = observations.get(key);
    if (existing && observation.observedAt < existing.observedAt) continue;
    if (
      existing &&
      observation.observedAt === existing.observedAt &&
      observation.value !== existing.value
    )
      throw new Error(
        `Conflicting retained observation for ${observation.modelId} on ${observation.benchmarkId}.`,
      );
    if (existing) {
      const { observedAt: _oldCapture, ...retained } = existing;
      const { observedAt: _newCapture, ...reported } = observation;
      if (stableJson(retained) === stableJson(reported)) continue;
    }
    observations.set(key, observation);
  }
  for (const root of roots)
    if (![...observations.values()].some((o) => o.benchmarkId === root))
      throw new Error(
        "Each capability needs observed initial reference scores before its unit can be frozen.",
      );
  const resolved = resolveHistoricalModelIdentities(
    [...models.values()],
    [...observations.values()],
  );
  const families = new Map(resolved.models.map((model) => [model.id, model.family]));
  const data: HistoricalDataset = {
    ...incoming,
    reference,
    rootBenchmarkIds,
    models: resolved.models,
    benchmarks: [...benchmarks.values()].sort((a, b) => a.id.localeCompare(b.id)),
    observations: resolved.observations,
  };
  delete data.prepared;
  delete data.scale;
  data.releaseId = historicalReleaseId(data);
  // A repeated source capture does not change evidence or earn another graph fit.
  if (
    previous &&
    data.releaseId ===
      historicalReleaseId({
        ...data,
        models: previous.models,
        benchmarks: previous.benchmarks,
        observations: previous.observations,
      })
  ) {
    data.scale = previous;
    return data;
  }
  const byBenchmark = new Map<string, Map<string, number>>();
  for (const observation of data.observations) {
    // Retain every checkpoint label for audit; only supported references define units or override an evidence-based estimate.
    if (
      roots.has(observation.benchmarkId) &&
      !((observation.referenceConfidence ?? 0) >= MINIMUM_REFERENCE_EVIDENCE_SUPPORT)
    )
      continue;
    const definition = benchmarks.get(observation.benchmarkId);
    if (!definition || !isInformativeValue(definition, observation.value, parameters)) continue;
    const value = timelineNativeValue(definition, observation.value);
    if (value == null) continue;
    const values = byBenchmark.get(definition.id) ?? new Map<string, number>();
    values.set(observation.modelId, value);
    byBenchmark.set(definition.id, values);
  }
  const fitted = new Map<string, TimelineLink | null>();
  const fitCapability = (capability: TimelineCapability) => {
    const definitions = data.benchmarks.filter(
      (b) =>
        b.weights[capability] > 0 &&
        !hasUnresolvedVersion(b) &&
        (!isReferenceBenchmark(b) || b.id === rootBenchmarkIds[capability]),
    );
    const links = new Map(
      (previous?.dimensions[capability].links ?? []).map((link) => [link.id, link]),
    );
    for (let i = 0; i < definitions.length; i++) {
      const left = definitions[i]!;
      const leftValues = byBenchmark.get(left.id);
      if (!leftValues) continue;
      for (const right of definitions.slice(i + 1)) {
        const id = timelineLinkId(left.id, right.id);
        if (links.has(id)) continue;
        if (!fitted.has(id)) {
          const rightValues = byBenchmark.get(right.id);
          const pairs = rightValues
            ? [...leftValues].flatMap(([modelId, value]) => {
                const peer = rightValues.get(modelId);
                return peer == null
                  ? []
                  : [{ family: families.get(modelId)!, left: value, right: peer }];
              })
            : [];
          fitted.set(id, fitTimelineLink(left.id, right.id, pairs, parameters));
        }
        const link = fitted.get(id);
        if (link) links.set(id, link);
      }
    }
    const orderedLinks = [...links.values()].sort((a, b) => a.id.localeCompare(b.id));
    const nodes = [
      ...extendTimelineGraph(
        orderedLinks,
        previous?.dimensions[capability].nodes ?? [
          {
            benchmarkId: rootBenchmarkIds[capability],
            slope: 1,
            offset: 0,
            path: [rootBenchmarkIds[capability]],
            errors: [],
            disagreement: 0,
          },
        ],
      ),
    ].sort((a, b) => a.benchmarkId.localeCompare(b.benchmarkId));
    return { nodes, links: orderedLinks };
  };
  const scale: TimelineScale = {
    qualityTransform: "linear",
    id: "",
    parentId: previous?.id ?? null,
    parameters,
    minimumReferenceConfidence: MINIMUM_REFERENCE_EVIDENCE_SUPPORT,
    reference,
    rootBenchmarkIds,
    models: data.models,
    benchmarks: data.benchmarks,
    observations: data.observations,
    dimensions: { intelligence: fitCapability("intelligence"), agentic: fitCapability("agentic") },
  };
  scale.id = timelineScaleId(scale, data.releaseId);
  data.scale = previous?.id === scale.id ? previous : scale;
  return data;
}

/** Fingerprint what fixes a scale's positions: its fit parameters, quality transform, reference floor, measured release, and fitted graphs. */
export function timelineScaleId(
  scale: Pick<
    TimelineScale,
    "parameters" | "qualityTransform" | "minimumReferenceConfidence" | "dimensions"
  >,
  releaseId: string,
): string {
  return createHash("sha256")
    .update(
      stableJson({
        parameters: scale.parameters,
        qualityTransform: scale.qualityTransform,
        minimumReferenceConfidence: scale.minimumReferenceConfidence,
        releaseId,
        dimensions: scale.dimensions,
      }),
    )
    .digest("hex");
}

/** Fingerprint the measured release and its method, excluding query parameters, display anchors, and reconstructed cells. */
export function historicalReleaseId(data: HistoricalDataset): string {
  return createHash("sha256")
    .update(
      stableJson({
        referenceId: data.reference.id,
        models: [...data.models].sort((a, b) => a.id.localeCompare(b.id)),
        benchmarks: [...data.benchmarks].sort((a, b) => a.id.localeCompare(b.id)),
        observations: [...data.observations].sort(
          (a, b) =>
            a.modelId.localeCompare(b.modelId) || a.benchmarkId.localeCompare(b.benchmarkId),
        ),
      }),
    )
    .digest("hex");
}

function observationKey(observation: HistoricalObservation): string {
  return `${observation.modelId}\u0000${observation.benchmarkId}`;
}
