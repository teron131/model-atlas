"use client";

/** The table toolbar owns column presets, the table search with the labels and benchmarks it suggests and the labels it names, and how rows display (their limit, and one row per model or per reasoning effort); the table search narrows the rows the global filters admit. */

import { Columns3, Search } from "lucide-react";
import { Fragment, useMemo, useRef } from "react";

import { DomainChip } from "../../shared/DomainShares";
import { MAX_SUGGESTIONS, SuggestionOption, useModelSuggestions } from "../shared/ModelSuggestions";
import {
  type SearchedLabel,
  TABLE_COLUMN_PRESETS,
  type TableColumnPreset,
  type TableSearchSuggestion,
  tableSearchSuggestions,
  withSuggestion,
} from "./column-views";
import { DisplayControls, type DisplayControlsProps } from "./DisplayControls";

import suggestionStyles from "../shared/model-suggestions.module.css";
import styles from "./leaderboard-controls.module.css";

const SUGGESTIONS_ID = "table-search-suggestions";

export function LeaderboardControls({
  preset,
  query,
  resultLabel,
  searchedLabels,
  isColumnSearch,
  display,
  onPresetChange,
  onQueryChange,
}: {
  preset: TableColumnPreset;
  query: string;
  resultLabel: string | null;
  /** The labels the search names, each said under the toolbar with its count of benchmarks. */
  searchedLabels: readonly SearchedLabel[];
  isColumnSearch: boolean;
  display: DisplayControlsProps;
  onPresetChange: (preset: TableColumnPreset) => void;
  onQueryChange: (query: string) => void;
}) {
  const suggestions = useMemo(
    () => tableSearchSuggestions(query).slice(0, MAX_SUGGESTIONS),
    [query],
  );
  const suggestion = useModelSuggestions(SUGGESTIONS_ID, suggestions, (item) =>
    onQueryChange(withSuggestion(query, item.name)),
  );
  // Whether the arrows chose the lit suggestion, as against the pointer passing over it.
  const arrowed = useRef(false);
  return (
    <section className={styles.controls} aria-label="Leaderboard controls" data-capture-exclude>
      <div className={styles.row}>
        <div className={styles.presets} role="group" aria-label="Column preset">
          <Columns3 size={15} aria-hidden="true" />
          {TABLE_COLUMN_PRESETS.map((option) => (
            <button
              type="button"
              key={option.key}
              className="selection-choice"
              aria-pressed={!isColumnSearch && preset === option.key}
              onClick={() => onPresetChange(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className={styles.query}>
          <label className={styles.search}>
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search table"
              placeholder="Search table …"
              title="Name labels or columns to show them and models to list only them; separate parts with commas and use * as a wildcard."
              {...suggestion.inputProps}
              value={query}
              onChange={(event) => {
                arrowed.current = false;
                onQueryChange(event.currentTarget.value);
                suggestion.show();
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") arrowed.current = true;
                // Enter takes a suggestion only once the arrows have chosen one, so neither a query typed in full nor a pointer resting where the list opened rewrites it.
                if (
                  event.key === "Enter" &&
                  !(arrowed.current && suggestion.inputProps["aria-activedescendant"] != null)
                ) {
                  suggestion.hide();
                } else {
                  suggestion.inputProps.onKeyDown(event);
                }
              }}
            />
          </label>
          {suggestion.listOpen ? (
            <TableSearchSuggestions
              {...suggestion.listProps}
              onActive={(index) => {
                arrowed.current = false;
                suggestion.listProps.onActive(index);
              }}
            />
          ) : null}
        </div>
        {resultLabel ? (
          <output className={styles.result} aria-live="polite">
            {resultLabel}
          </output>
        ) : null}
        <div className={styles.display}>
          <DisplayControls {...display} />
        </div>
      </div>
      {searchedLabels.length > 0 ? (
        <p className={styles.labels}>
          {searchedLabels.map(({ domain, name, benchmarks }) => (
            <span key={domain}>
              <DomainChip domain={domain} />
              <strong>{name}</strong>
              {`label · ${benchmarkCount(benchmarks)}`}
            </span>
          ))}
        </p>
      ) : null}
    </section>
  );
}

/** The search's suggestions on the model search's surface: labels under one heading and benchmarks under another, each row a label's chip, a name, and a note. */
function TableSearchSuggestions({
  id,
  suggestions,
  active,
  onActive,
  onPick,
}: {
  id: string;
  suggestions: readonly TableSearchSuggestion[];
  active: number;
  onActive: (index: number) => void;
  onPick: (item: TableSearchSuggestion) => void;
}) {
  return (
    <ul
      id={id}
      className={`${suggestionStyles.suggestions} ${styles.suggestions}`}
      role="listbox"
      aria-label="Matching labels and benchmarks"
    >
      {suggestions.map((item, index) => (
        <Fragment key={item.kind === "label" ? item.domain : item.key}>
          {item.kind === suggestions[index - 1]?.kind ? null : (
            <li className={styles.heading} role="presentation">
              {item.kind === "label" ? "Labels" : "Benchmarks"}
            </li>
          )}
          <SuggestionOption
            id={`${id}-${index}`}
            selected={index === active}
            onActive={() => onActive(index)}
            onPick={() => onPick(item)}
          >
            {item.domain == null ? (
              <span aria-hidden="true" />
            ) : (
              <DomainChip domain={item.domain} />
            )}
            <span className={suggestionStyles.name}>{item.name}</span>
            <span className={`${suggestionStyles.score} ${styles.note}`}>
              {item.kind === "label" ? benchmarkCount(item.benchmarks) : item.column}
            </span>
          </SuggestionOption>
        </Fragment>
      ))}
    </ul>
  );
}

function benchmarkCount(count: number): string {
  return `${count} ${count === 1 ? "benchmark" : "benchmarks"}`;
}
