/** How one update of a model variant reads at a glance: the scores it moved, which way, and when. The leaderboard's change cell and the model sheet's history both print these. */

import type {
  ModelAtlasScoreChange,
  ModelAtlasScoreMove,
} from "../../../src/model-atlas/stats/types";
import { formatRefreshDate, signedDelta } from "../shared/format";

/** Every score the update moved, headline first; payloads published before update-level fields, and browser copies of them, carry the headline move alone. */
export function changeScores(change: ModelAtlasScoreChange): readonly ModelAtlasScoreMove[] {
  return change.scores ?? [change];
}

export function changeShortDate(change: ModelAtlasScoreChange): string {
  return formatRefreshDate(change.refresh_id, "short");
}

/** The headline score's move, or what the update did to it when its score number held. */
export function headlineMove(change: ModelAtlasScoreChange): string {
  if (change.score_delta == null) {
    return change.rank_after === 1 ? "new #1" : "new";
  }
  if (change.score_delta !== 0) {
    return signedDelta(change.score_delta);
  }
  if (
    change.rank_before != null &&
    change.rank_after != null &&
    change.rank_before !== change.rank_after
  ) {
    return `#${change.rank_before}→#${change.rank_after}`;
  }
  return "support";
}

export type MoveDirection = "up" | "down" | "new";

export function moveDirection(move: Pick<ModelAtlasScoreMove, "score_delta">): MoveDirection {
  return move.score_delta == null ? "new" : move.score_delta < 0 ? "down" : "up";
}
