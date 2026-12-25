/** The dashboard's view toggle: a segmented control for choosing one option beside a plot, such as an axis measure or a range preset. */

import { useHorizontalChoice } from "../../shared/use-horizontal-choice";

import styles from "./graphs.module.css";

type ChartToggleOption<TKey extends string> = {
  key: TKey;
  label: string;
  title?: string;
};

/** `onPreview` reports the option under the pointer or keyboard focus, and `null` when it leaves, so a plot can light the mark an option names. */
export function ChartToggle<TKey extends string>({
  legend,
  options,
  selectedKey,
  onSelect,
  onPreview,
}: {
  legend: string;
  options: Array<ChartToggleOption<TKey>>;
  /** Null while none of the options is on show, as after a range preset's window is dragged. */
  selectedKey: TKey | null;
  onSelect: (key: TKey) => void;
  onPreview?: (key: TKey | null) => void;
}) {
  const stripRef = useHorizontalChoice<HTMLFieldSetElement>(selectedKey ?? "");
  return (
    <fieldset className={`${styles.metricToggle} horizontal-choice-strip`} ref={stripRef}>
      <legend className="visually-hidden">{legend}</legend>
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          className="selection-choice"
          aria-pressed={option.key === selectedKey}
          title={option.title}
          onClick={() => {
            if (option.key !== selectedKey) onSelect(option.key);
          }}
          onPointerEnter={() => onPreview?.(option.key)}
          onPointerLeave={() => onPreview?.(null)}
          onFocus={() => onPreview?.(option.key)}
          onBlur={() => onPreview?.(null)}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
}
