"use client";

/** The leaderboard toolbar searches within the global filters, chooses columns and controls the table and bars. */

import { Check, Columns3 } from "lucide-react";
import { Fragment, useMemo, useRef } from "react";

import { DomainChip } from "../../shared/DomainShares";
import { useMediaQuery } from "../../shared/use-media-query";
import {
  MAX_SUGGESTIONS,
  SuggestionField,
  type SuggestionListProps,
  SuggestionOption,
  useModelSuggestions,
} from "../shared/ModelSuggestions";
import { useDismissibleDetails } from "../shared/use-dismissible-details";
import {
  type SearchedLabel,
  TABLE_COLUMN_PRESETS,
  type TableColumnPreset,
  type TableSearchSuggestion,
  tableSearchSuggestions,
  withSuggestion,
} from "./column-views";
import { DisplayControls, type DisplayControlsProps } from "./DisplayControls";

import checklist from "../shared/checklist.module.css";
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
  const picker = useRef<HTMLDetailsElement>(null);
  useDismissibleDetails(picker);
  const compact = useMediaQuery("(max-width: 640px)");
  const selection = TABLE_COLUMN_PRESETS.find((option) => !isColumnSearch && option.key === preset);
  const columnLabel = selection?.label ?? "Custom columns";
  const iconOnly = compact && (isColumnSearch || preset === "all");
  // Whether the arrows chose the lit suggestion, as against the pointer passing over it.
  const arrowed = useRef(false);
  return (
    <section className={styles.controls} aria-label="Leaderboard controls" data-capture-exclude>
      <div className={styles.row}>
        <div className={styles.query}>
          <SuggestionField
            className={styles.search}
            aria-label="Search table"
            placeholder={compact ? "Search" : "Search models or columns"}
            title="Name labels or columns to show them and models to list only them; separate parts with commas and use * as a wildcard."
            suggestion={suggestion}
            value={query}
            onQueryChange={(value) => {
              arrowed.current = false;
              onQueryChange(value);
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
        <details
          ref={picker}
          className={`${checklist.picker} ${styles.presets}`}
          aria-label="Column preset"
        >
          <summary aria-label={`Column preset, ${columnLabel}`} title={columnLabel}>
            {!compact || iconOnly ? <Columns3 size={15} aria-hidden="true" /> : null}
            {iconOnly ? null : <span>{columnLabel}</span>}
          </summary>
          <div className={`${checklist.menu} ${styles.menu}`}>
            {TABLE_COLUMN_PRESETS.map((option) => (
              <button
                type="button"
                key={option.key}
                aria-pressed={selection === option}
                onClick={() => {
                  const root = picker.current!;
                  root.open = false;
                  root.querySelector("summary")?.focus();
                  onPresetChange(option.key);
                }}
              >
                {option.label}
                {selection === option ? <Check size={14} aria-hidden="true" /> : null}
              </button>
            ))}
          </div>
        </details>
        <DisplayControls {...display} />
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
function TableSearchSuggestions(list: SuggestionListProps<TableSearchSuggestion>) {
  const { id, suggestions } = list;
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
          <SuggestionOption list={list} index={index}>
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
