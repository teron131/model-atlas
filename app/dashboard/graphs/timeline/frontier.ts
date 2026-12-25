/** The Timeline's record rule, and the labs that lead by it. A model sets or ties a record, on the field's frontier and on each leading lab's line, only with enough evidence support, whatever its release age or current portfolio membership. */

/** The evidence support a model needs to set a record, on the field's frontier and on each lab's line. */
export const RECORD_MINIMUM_SUPPORT = 0.6;
export const LEADING_LAB_COUNT = 10;
export const LAB_MINIMUM_MODELS = 6;

type Candidate = {
  score: number;
  coverage: number | null;
  releaseDate: string | null;
};

/** Whether a model has the evidence support a record needs; unknown support never does. */
function hasRecordSupport({ coverage }: Pick<Candidate, "coverage">): boolean {
  return coverage != null && coverage >= RECORD_MINIMUM_SUPPORT;
}

/** Coverage is prepared against retained evidence before view filters. */
export function coverageFrontier<T extends Candidate>(points: readonly T[]): T[] {
  let best = -Infinity;
  return points
    .filter(hasRecordSupport)
    .sort((a, b) => (a.releaseDate ?? "").localeCompare(b.releaseDate ?? "") || b.score - a.score)
    .filter((point) => {
      if (point.score <= best) return false;
      best = point.score;
      return true;
    });
}

/** Supported models that match the record standing at their release at the readout's one-decimal precision; they sit on the frontier without setting a record. */
export function frontierTies<T extends Candidate & { id: string }>(
  points: readonly T[],
  records: readonly T[],
): T[] {
  const recordIds = new Set(records.map((record) => record.id));
  return points.filter((point) => {
    if (recordIds.has(point.id) || !hasRecordSupport(point)) return false;
    const standing = records
      .filter((record) => (record.releaseDate ?? "") <= (point.releaseDate ?? ""))
      .at(-1);
    return standing != null && standing.score.toFixed(1) === point.score.toFixed(1);
  });
}

type LabFrontier<T extends Candidate & { id: string; provider: string }> = {
  provider: string;
  records: T[];
};

/** Rank eligible labs by the highest supported index they had reached by `end`, in epoch ms, each with its records until then; a lab is eligible by all its charted models, whatever `end` is. */
export function leadingLabs<T extends Candidate & { id: string; provider: string }>(
  points: readonly T[],
  end: number,
): LabFrontier<T>[] {
  const groups = new Map<string, Map<string, T>>();
  for (const point of points) {
    const models = groups.get(point.provider) ?? new Map<string, T>();
    models.set(point.id, point);
    groups.set(point.provider, models);
  }
  return [...groups]
    .flatMap(([provider, group]) => {
      const models = [...group.values()];
      if (models.length < LAB_MINIMUM_MODELS) return [];
      const records = coverageFrontier(
        models.filter(({ releaseDate }) => releaseDate != null && Date.parse(releaseDate) <= end),
      );
      return records.length ? [{ provider, records }] : [];
    })
    .sort(
      (a, b) =>
        b.records.at(-1)!.score - a.records.at(-1)!.score || a.provider.localeCompare(b.provider),
    )
    .slice(0, LEADING_LAB_COUNT);
}
