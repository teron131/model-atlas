/** The dashboard's checklist: a searchable list of choices with an All row, an optional preset row, and sortable columns, which the benchmark, organization, and provider pickers render, and the sort control and ordering that the evidence tables share with it. */

import { Boxes, Star } from "lucide-react";
import { type CSSProperties, type ReactNode, useState } from "react";

import { filterSearchDocuments } from "./search";

import styles from "./checklist.module.css";

type SortDirection = "ascending" | "descending";

type ChecklistActionProps = {
  label: string;
  checked: boolean;
  mixed?: boolean;
  onSelect: () => void;
};

export type ChecklistSort<K extends string> = { key: K; direction: SortDirection };

/** The name column: a lab carries its logo, or its initial when it has none, and a benchmark may carry its unit beneath. */
type NameColumn<T> = { label: string; sort: SortDirection; text: (item: T) => string } & (
  | { logo: (item: T) => string }
  | { detail?: (item: T) => string | undefined }
);

/** A column of figures, sorted by `value`, missing values last, and shown as `text`; with `logo`, a column of names such as a model's lab, read from the left like the name column. */
type ChecklistColumn<T, K extends string> = {
  key: K;
  label: string;
  sort: SortDirection;
  value: (item: T) => number | string | null;
  text: (item: T) => string;
  title?: (item: T) => string;
  logo?: (item: T) => string;
};

/**
 * Searching and sorting change only which rows show and in what order, never what is ticked; `checked` and `onToggle` own the selection.
 * The All row ticks while `all.checked`, shows a dash while `all.mixed`, and leaves what choosing it means to `all.onSelect`; a preset row, a default selection such as the leaderboard bars' lineup, ticks while `preset.checked` and restores it through `preset.onSelect`.
 * With `checkedFirst`, the items ticked when the list mounts lead it in the sorted order, and ticking afterwards moves nothing, so a picker that mounts the list on each opening shows its selection on top without rows jumping under the pointer.
 */
export function Checklist<T, K extends string>({
  items,
  itemKey,
  name,
  columns,
  initialSort,
  search,
  note,
  all,
  preset,
  checkedFirst = false,
  empty,
  checked,
  onToggle,
}: {
  items: readonly T[];
  itemKey: (item: T) => string;
  name: NameColumn<T>;
  columns: readonly ChecklistColumn<T, K>[];
  initialSort: ChecklistSort<"name" | K>;
  search: { label: string; placeholder: string; context?: (item: T) => unknown };
  note?: string;
  all: ChecklistActionProps;
  preset?: Omit<ChecklistActionProps, "mixed">;
  checkedFirst?: boolean;
  empty: string;
  checked: (item: T) => boolean;
  onToggle: (item: T, checked: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [leading] = useState(() =>
    checkedFirst ? new Set(items.filter(checked).map(itemKey)) : null,
  );
  // The name column is no figure column, so a key no column claims sorts by name.
  const [sort, sortBy] = useChecklistSort(
    (key: "name" | K) => columns.find((column) => column.key === key)?.sort ?? name.sort,
    initialSort,
  );
  const sortValue = columns.find((column) => column.key === sort.key)?.value ?? name.text;
  const sorted = sortChecklist(
    filterSearchDocuments(
      query,
      items.map((item) => ({
        value: item,
        primary: [name.text(item), itemKey(item)],
        context: search.context?.(item),
      })),
    ),
    sort,
    sortValue,
    name.text,
  );
  const visible =
    leading == null
      ? sorted
      : [
          ...sorted.filter((item) => leading.has(itemKey(item))),
          ...sorted.filter((item) => !leading.has(itemKey(item))),
        ];
  const logo = "logo" in name ? name.logo : null;
  return (
    <div className={styles.checklist}>
      <div className={styles.search}>
        <input
          type="search"
          aria-label={search.label}
          value={query}
          placeholder={search.placeholder}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {note ? <p className={styles.note}>{note}</p> : null}
      <ChecklistAction {...all} icon={logo && Boxes} />
      {preset && <ChecklistAction {...preset} icon={logo && Star} />}
      <div className={styles.options} style={{ "--figures": columns.length } as CSSProperties}>
        <div className={styles.header} role="row">
          <span />
          <SortHeader label={name.label} sortKey="name" sort={sort} onSort={sortBy} />
          {columns.map((column) => (
            <SortHeader
              key={column.key}
              label={column.label}
              sortKey={column.key}
              sort={sort}
              onSort={sortBy}
              named={column.logo != null}
            />
          ))}
        </div>
        {visible.map((item) => {
          const text = name.text(item);
          const detail = "detail" in name ? name.detail?.(item) : undefined;
          return (
            <label key={itemKey(item)} className={styles.row}>
              <ChecklistBox
                label={text}
                checked={checked(item)}
                onChange={(next) => onToggle(item, next)}
              />
              <span className={styles.name}>
                {logo ? <Logo src={logo(item)} label={text} /> : null}
                <span className={styles.label}>
                  {text}
                  {detail ? <span className={styles.detail}>{detail}</span> : null}
                </span>
              </span>
              {columns.map((column) =>
                column.logo ? (
                  <span key={column.key} className={styles.named} title={column.title?.(item)}>
                    <Logo src={column.logo(item)} label={column.text(item)} />
                    <span className={styles.label}>{column.text(item)}</span>
                  </span>
                ) : (
                  <span key={column.key} className={styles.figure} title={column.title?.(item)}>
                    {column.text(item)}
                  </span>
                ),
              )}
            </label>
          );
        })}
        {visible.length === 0 ? <p className={styles.empty}>{empty}</p> : null}
      </div>
    </div>
  );
}

function ChecklistAction({
  label,
  icon: Icon,
  checked,
  mixed = false,
  onSelect,
}: ChecklistActionProps & {
  icon: typeof Boxes | null;
}) {
  return (
    <label className={`${styles.row} ${styles.all}`}>
      <ChecklistBox checked={checked} mixed={mixed} onChange={onSelect} />
      <span className={styles.name}>
        {Icon && <Icon className={styles.logo} aria-hidden="true" />}
        <span className={styles.label}>{label}</span>
      </span>
    </label>
  );
}

export function ChecklistBox({
  label,
  checked,
  mixed,
  onChange,
}: {
  label?: string;
  checked: boolean;
  mixed?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <>
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        ref={
          mixed == null
            ? undefined
            : (input) => {
                if (input) input.indeterminate = mixed;
              }
        }
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <span className={styles.mark} aria-hidden="true" />
    </>
  );
}

/** A column's sort control: its label, then a mark lit on the way the column sorts, if it does; the header cell around it carries the matching `aria-sort`. */
export function SortButton({
  direction,
  onSort,
  className,
  children,
}: {
  direction: SortDirection | "none";
  onSort: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={className ? `${styles.sortButton} ${className}` : styles.sortButton}
      data-sort-state={direction}
      onClick={onSort}
    >
      {children}
      <span className={styles.sortIndicator} aria-hidden="true" />
    </button>
  );
}

/** Clicking a column sorts by it in its natural direction, given by `directionOf`, and clicking it again reverses it. */
export function useChecklistSort<K extends string>(
  directionOf: (key: K) => SortDirection,
  initial: ChecklistSort<NoInfer<K>>,
) {
  const [sort, setSort] = useState(initial);
  const sortBy = (key: K) =>
    setSort((current) => ({
      key,
      direction:
        current.key === key
          ? current.direction === "ascending"
            ? "descending"
            : "ascending"
          : directionOf(key),
    }));
  return [sort, sortBy] as const;
}

/** Items in the sorted column's order, missing values last in either direction and ties by label. */
export function sortChecklist<T, K extends string>(
  items: readonly T[],
  sort: ChecklistSort<K>,
  value: (item: T) => string | number | null,
  label: (item: T) => string,
): T[] {
  const byLabel = (left: T, right: T) =>
    label(left).localeCompare(label(right), undefined, { numeric: true });
  return [...items].sort((left, right) => {
    const a = value(left);
    const b = value(right);
    if (a == null || b == null)
      return a == null && b == null ? byLabel(left, right) : a == null ? 1 : -1;
    const comparison =
      typeof a === "string" || typeof b === "string"
        ? String(a).localeCompare(String(b), undefined, { numeric: true })
        : a - b;
    return (sort.direction === "ascending" ? comparison : -comparison) || byLabel(left, right);
  });
}

function SortHeader<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  named = false,
}: {
  label: string;
  sortKey: K;
  sort: ChecklistSort<K>;
  onSort: (key: K) => void;
  named?: boolean;
}) {
  const direction = sort.key === sortKey ? sort.direction : "none";
  return (
    <span
      className={named ? `${styles.sortHeader} ${styles.namedHeader}` : styles.sortHeader}
      role="columnheader"
      aria-sort={direction}
    >
      <SortButton direction={direction} onSort={() => onSort(sortKey)}>
        {label}
      </SortButton>
    </span>
  );
}

function Logo({ src, label }: { src: string; label: string }) {
  return src ? (
    <img className={styles.logo} src={src} alt="" width={18} height={18} loading="lazy" />
  ) : (
    <span className={styles.logo} aria-hidden="true">
      {label.slice(0, 1)}
    </span>
  );
}
