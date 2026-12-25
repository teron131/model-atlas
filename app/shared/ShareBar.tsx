"use client";

/** Share bars that answer the pointer: pointing a share's segment or its legend entry lights the pair and dims the rest, so a thin segment is told apart without matching colours. The marks inside a card answer it by the same `usePointed`. It is a client module apart from DomainShares because server-rendered documentation calls that module's helpers directly. */

import { type PointerEvent, useState } from "react";

import type { BenchmarkDomain } from "../../src/model-atlas/benchmarks/catalog";
import { DomainChip, type DomainShare } from "./DomainShares";

/** A benchmark's domain shares as one bar of their colours, heaviest first, each then named with its icon and percent as the map's legend names a block. */
export function DomainShareBar({ domains }: { domains: readonly DomainShare[] }) {
  const pointable = usePointedShare();
  return (
    <div className="domain-shares">
      <div className="domain-shares-bar" aria-hidden>
        {domains.map(({ domain, share }) => (
          <span
            key={domain}
            style={{ flexGrow: share, background: `var(--domain-tone-${domain})` }}
            {...pointable(domain)}
          />
        ))}
      </div>
      <DomainShareLegend domains={domains} pointable={pointable} />
    </div>
  );
}

/** Each domain share named with its icon and percent; `pointable` pairs an entry with its segment in a share bar. */
export function DomainShareLegend({
  domains,
  pointable,
}: {
  domains: readonly DomainShare[];
  pointable?: ReturnType<typeof usePointedShare>;
}) {
  return (
    <ul className="column-weights-legend">
      {domains.map(({ domain, name, share }) => (
        <li key={domain} data-domain={domain} {...pointable?.(domain)}>
          <DomainChip domain={domain} />
          <span>{name}</span>
          <span>{share}%</span>
        </li>
      ))}
    </ul>
  );
}

/** Props that make one domain's segment and legend entry a pointing pair: while any domain is pointed, its own carry `data-state="lit"` and every other's `"dim"`. */
function usePointedShare() {
  const [pointed, pointing] = usePointed<BenchmarkDomain>();
  return (domain: BenchmarkDomain) => ({
    "data-state": pointed == null ? undefined : domain === pointed ? "lit" : "dim",
    ...pointing(domain),
  });
}

/** Which of several marks is pointed, and the props that let a mark be: a mouse points at the one it is over, and a finger, which cannot rest on one, taps it on and off. */
export function usePointed<T extends string>() {
  const [pointed, setPointed] = useState<T | null>(null);
  const pointing = (mark: T) => ({
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType === "mouse") setPointed(mark);
    },
    onPointerLeave: (event: PointerEvent) => {
      if (event.pointerType === "mouse") setPointed(null);
    },
    onPointerUp: (event: PointerEvent) => {
      if (event.pointerType !== "mouse") setPointed((last) => (last === mark ? null : mark));
    },
  });
  return [pointed, pointing] as const;
}
