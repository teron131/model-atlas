"use client";

/** Server markup and hydration start unmatched. Views mounted after hydration need the real breakpoint on their first render, before tables hold column widths and plots measure labels. */

import { useCallback, useMemo, useSyncExternalStore } from "react";

export function useMediaQuery(query: string): boolean {
  const media = useMemo(
    () => (typeof window === "undefined" ? null : window.matchMedia(query)),
    [query],
  );
  const subscribe = useCallback(
    (notify: () => void) => {
      media?.addEventListener("change", notify);
      return () => media?.removeEventListener("change", notify);
    },
    [media],
  );
  return useSyncExternalStore(
    subscribe,
    () => media?.matches ?? false,
    () => false,
  );
}

/** Whether the reader asks for less motion, read at the moment a script is about to move something. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
