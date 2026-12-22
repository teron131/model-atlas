/** The dashboard's view toggle: a segmented control for choosing one option beside a plot, such as an axis measure or a range preset, and the fade every such choice changes the page with. */

import { flushSync } from "react-dom";

import { useHorizontalChoice } from "../../shared/use-horizontal-choice";

import styles from "./graphs.module.css";

type GraphToggleOption<TKey extends string> = {
  key: TKey;
  label: string;
  title?: string;
};

/** `onPreview` reports the option under the pointer or keyboard focus, and `null` when it leaves, so a plot can light the mark an option names. */
export function GraphToggle<TKey extends string>({
  legend,
  options,
  selectedKey,
  onSelect,
  onPreview,
}: {
  legend: string;
  options: Array<GraphToggleOption<TKey>>;
  selectedKey: TKey;
  onSelect: (key: TKey) => void;
  onPreview?: (key: TKey | null) => void;
}) {
  const stripRef = useHorizontalChoice<HTMLFieldSetElement>(selectedKey);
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
            if (option.key !== selectedKey) crossfade(() => onSelect(option.key));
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

/** Fade from the page as it stands to the page after `change`, so choosing a view or a measure never cuts. Browsers without view transitions, and readers who ask for less motion, get the change at once. */
export function crossfade(change: () => void) {
  if (
    !("startViewTransition" in document) ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return change();
  // The browser takes its picture of the new page when the callback returns, so the change must be on the page by then.
  const transition = document.startViewTransition(() => flushSync(change));
  // A second choice skips the first one's fade, which rejects this promise and nothing else.
  transition.ready.catch(() => {});
}
