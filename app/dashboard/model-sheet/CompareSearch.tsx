"use client";

/** The sheet's compare search: from the head of every sheet it suggests models to open beside the kept one, the nearest in Intelligence before anything is typed, so a comparison starts or changes partner without leaving the sheet. */

import { useMemo, useState } from "react";

import { canonicalModelKey } from "../../../src/model-atlas/identity/normalization";
import { collapsedModels } from "../../../src/model-atlas/stats/model-variants";
import type { ModelAtlasModel } from "../../../src/model-atlas/stats/types";
import { useMediaQuery } from "../../shared/use-media-query";
import {
  catalogSuggestions,
  MAX_SUGGESTIONS,
  ModelSuggestionList,
  modelSuggestionRow,
  SuggestionField,
  useModelSuggestions,
} from "../shared/ModelSuggestions";
import { hasSearchQuery } from "../shared/search";
import { familyName, type SheetEntry } from "./entries";

import styles from "./model-sheet.module.css";

const SUGGESTIONS_ID = "model-sheet-compare-suggestions";

/**
 * Search every model in the snapshot, whatever the dashboard's filters hide, since a comparison may cross them; no model of the kept model's family, nor of the partner already beside it, is offered.
 * `onPick` receives the chosen model's collapsed row.
 */
export function CompareSearch({
  kept,
  partner,
  models,
  onPick,
}: {
  kept: SheetEntry;
  partner: SheetEntry | undefined;
  models: ModelAtlasModel[];
  onPick: (model: ModelAtlasModel) => void;
}) {
  const [query, setQuery] = useState("");
  const compact = useMediaQuery("(max-width: 520px)");
  const keptModel = kept.row.model;
  const partnerModel = partner?.row.model;
  const suggestions = useMemo(() => {
    const shown = new Set(
      [keptModel, partnerModel].flatMap((model) => (model == null ? [] : canonicalModelKey(model))),
    );
    const offered = (model: ModelAtlasModel) => !shown.has(canonicalModelKey(model));
    if (!hasSearchQuery(query)) return nearestModels(models.filter(offered), keptModel);
    return catalogSuggestions(models, query).filter(offered);
  }, [models, query, keptModel, partnerModel]);
  const suggestion = useModelSuggestions(SUGGESTIONS_ID, suggestions, (model) => {
    setQuery("");
    onPick({ ...model, reasoning_effort: null });
  });
  const name = familyName(kept);
  const prompt = compact ? "Compare…" : `Compare ${name} with…`;

  return (
    // The suggestions hang from the field itself, over the evidence below the head.
    <div className={styles.compareSearch} data-searching={suggestion.open || undefined}>
      <SuggestionField
        className={styles.compareField}
        iconSize={14}
        aria-label={`Compare ${name} with`}
        placeholder={partner == null ? "Compare with…" : prompt}
        suggestion={suggestion}
        value={query}
        onQueryChange={setQuery}
        showOnFocus
        onKeyDown={(event) => {
          if (event.key === "Escape" && suggestion.open) {
            event.preventDefault();
            setQuery("");
            suggestion.hide();
          } else suggestion.inputProps.onKeyDown(event);
        }}
      />
      <ModelSuggestionList
        suggestion={suggestion}
        describe={modelSuggestionRow}
        empty="No other models match."
      />
    </div>
  );
}

/** The collapsed models closest to `model` in Intelligence, nearest first: the likeliest partners before a name is typed. */
function nearestModels(models: ModelAtlasModel[], model: ModelAtlasModel): ModelAtlasModel[] {
  const distance = (other: ModelAtlasModel) =>
    Math.abs(other.scores.intelligence_score - model.scores.intelligence_score);
  return collapsedModels(models)
    .sort((left, right) => distance(left) - distance(right))
    .slice(0, MAX_SUGGESTIONS);
}
