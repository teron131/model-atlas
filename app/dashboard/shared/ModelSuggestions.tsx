"use client";

/** The suggestion list and its keyboard navigation for the dashboard's search fields, and the ranked models they offer. Each field decides what choosing one does, and a field may offer other things, as the leaderboard's offers columns. */

import { Search } from "lucide-react";
import {
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useState,
} from "react";

import { canonicalModelKey } from "../../../src/model-atlas/identity/normalization";
import { collapsedModels } from "../../../src/model-atlas/stats/model-variants";
import type { ModelAtlasModel } from "../../../src/model-atlas/stats/types";
import { BrainIcon } from "../../shared/ScoreIcons";
import { formatScore } from "./format";
import { modelLogo, modelName } from "./model-display";
import { filterByGlobalModelFilters, type GlobalModelFilters } from "./model-filters";
import { providerBrandColor } from "./provider-theme";

import styles from "./model-suggestions.module.css";

export const MAX_SUGGESTIONS = 6;

/** What a suggestion row shows: its lab's logo and trace colour, its name, and its Intelligence. */
export type ModelSuggestionRow = {
  key: string;
  name: string;
  provider: string | null;
  /** An empty string leaves the logo's place blank. */
  logo: string;
  intelligence: number;
};

export function modelSuggestionRow(model: ModelAtlasModel): ModelSuggestionRow {
  return {
    key: canonicalModelKey(model),
    name: modelName(model),
    provider: model.provider,
    logo: modelLogo(model),
    intelligence: model.scores.intelligence_score,
  };
}

/** Search the whole snapshot even when a filter, such as the default release window, hides an older model from the charts. */
export function catalogSuggestions(models: ModelAtlasModel[], q: string) {
  return modelSuggestions(
    models,
    { q, provider: [], "max-cost": "all", rank: "all", days: "all", efforts: "best" },
    null,
  );
}

/** The strongest collapsed models the filters admit, with an exact name or id first. An empty query gives the Intelligence leaders. */
export function modelSuggestions(
  models: ModelAtlasModel[],
  filters: GlobalModelFilters,
  observedAt: number | null,
): ModelAtlasModel[] {
  const query = filters.q.trim().toLocaleLowerCase("en");
  const exact = (model: ModelAtlasModel) =>
    model.id?.toLocaleLowerCase("en") === query || model.name?.toLocaleLowerCase("en") === query;
  return filterByGlobalModelFilters(
    collapsedModels(models),
    (model) => model,
    { ...filters, efforts: "best" },
    observedAt,
  )
    .sort(
      (left, right) =>
        Number(exact(right)) - Number(exact(left)) ||
        right.scores.intelligence_score - left.scores.intelligence_score,
    )
    .slice(0, MAX_SUGGESTIONS);
}

const optionId = (listId: string, index: number) => `${listId}-${index}`;

/**
 * Combobox behaviour for a search field with suggestions, keyed to the listbox `id`.
 * Arrows move through the suggestions, wrapping at either end and reopening a closed list; Enter picks the chosen match, or the first; the first Escape only closes the list and keeps the search's text.
 */
export function useSuggestions<T>(
  id: string,
  suggestions: readonly T[],
  choose: (item: T) => void,
) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listOpen = open && suggestions.length > 0;
  const hide = () => setOpen(false);
  const pick = (item: T) => {
    hide();
    setActive(-1);
    choose(item);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (suggestions.length === 0) return;
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setOpen(true);
      setActive((index) => {
        if (!listOpen || index < 0) return step > 0 ? 0 : suggestions.length - 1;
        return (index + step + suggestions.length) % suggestions.length;
      });
    } else if (event.key === "Enter" && listOpen) {
      event.preventDefault();
      pick(suggestions[active] ?? suggestions[0]!);
    } else if (event.key === "Escape" && listOpen) {
      event.preventDefault();
      hide();
    }
  };
  return {
    listOpen,
    /** An open search with no suggestions can still show a message explaining why. */
    open,
    /** Typing reopens the list with nothing chosen yet. */
    show: () => {
      setOpen(true);
      setActive(-1);
    },
    hide,
    /** The search input's combobox attributes and handlers; the caller keeps its own value and change handler. */
    inputProps: {
      role: "combobox" as const,
      "aria-autocomplete": "list" as const,
      "aria-expanded": listOpen,
      "aria-controls": id,
      "aria-activedescendant": listOpen && active >= 0 ? optionId(id, active) : undefined,
      autoComplete: "off",
      spellCheck: false,
      onKeyDown,
      onBlur: hide,
    },
    listProps: {
      id,
      suggestions,
      active,
      onActive: setActive,
      onPick: pick,
    },
  };
}

type Suggestions<T> = ReturnType<typeof useSuggestions<T>>;
export type SuggestionListProps<T> = Suggestions<T>["listProps"];

export function SuggestionField<T>({
  className,
  iconSize = 15,
  suggestion,
  value,
  onQueryChange,
  showOnFocus = false,
  children,
  ...input
}: Pick<
  ComponentProps<"input">,
  "className" | "id" | "title" | "aria-keyshortcuts" | "onKeyDown"
> & {
  iconSize?: number;
  suggestion: Suggestions<T>;
  "aria-label": string;
  placeholder: string;
  value: string;
  onQueryChange: (query: string) => void;
  showOnFocus?: boolean;
  children?: ReactNode;
}) {
  const show = showOnFocus ? suggestion.show : undefined;
  return (
    <label className={className}>
      <Search size={iconSize} aria-hidden="true" />
      <input
        type="search"
        {...suggestion.inputProps}
        {...input}
        value={value}
        onFocus={show}
        onClick={show}
        onChange={(event) => {
          onQueryChange(event.currentTarget.value);
          suggestion.show();
        }}
      />
      {children}
    </label>
  );
}

export function SuggestionList<T>({
  suggestion,
  describe,
  empty,
}: {
  suggestion: Suggestions<T>;
  describe: (item: T) => ModelSuggestionRow;
  empty: ReactNode;
}) {
  if (!suggestion.open) return null;
  if (!suggestion.listOpen) {
    return empty == null ? null : (
      <p className={`${styles.suggestions} ${styles.status}`} role="status">
        {empty}
      </p>
    );
  }
  const { id, suggestions } = suggestion.listProps;
  return (
    <ul id={id} className={styles.suggestions} role="listbox" aria-label="Matching models">
      {suggestions.map((item, index) => {
        const row = describe(item);
        return (
          <SuggestionOption
            key={row.key}
            list={suggestion.listProps}
            index={index}
            style={{ "--row-provider": providerBrandColor(row.provider) } as CSSProperties}
          >
            {row.logo ? (
              <img className={styles.logo} src={row.logo} alt="" width={16} height={16} />
            ) : (
              <span className={styles.logo} aria-hidden="true" />
            )}
            <span className={styles.name}>{row.name}</span>
            <span className={styles.score}>
              <BrainIcon />
              <span className="visually-hidden">Intelligence</span>
              {formatScore(row.intelligence)}
            </span>
          </SuggestionOption>
        );
      })}
    </ul>
  );
}

/** Keep focus on the input until the click picks the option, so blur cannot close the list first. */
export function SuggestionOption<T>({
  list,
  index,
  style,
  children,
}: {
  list: SuggestionListProps<T>;
  index: number;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <li
      id={optionId(list.id, index)}
      role="option"
      aria-selected={index === list.active}
      style={style}
      onMouseDown={(event) => event.preventDefault()}
      onMouseEnter={() => list.onActive(index)}
      onClick={() => list.onPick(list.suggestions[index]!)}
    >
      {children}
    </li>
  );
}
