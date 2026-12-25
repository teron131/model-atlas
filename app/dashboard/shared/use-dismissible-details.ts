/** Dropdowns built on `<details>`, such as the benchmark, organization, and column pickers, close the same way: a press outside closes one, and Escape closes it and returns focus to its summary. */

import { type RefObject, useCallback, useEffect } from "react";

/** Returns the close that hands focus back to the summary, for a choice that also closes its picker. */
export function useDismissibleDetails(rootRef: RefObject<HTMLDetailsElement | null>) {
  const close = useCallback(() => {
    const root = rootRef.current;
    if (!root?.open) return;
    root.open = false;
    root.querySelector("summary")?.focus();
  }, [rootRef]);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const root = rootRef.current;
      if (root?.open && !root.contains(event.target as Node)) root.open = false;
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [rootRef, close]);

  return close;
}
