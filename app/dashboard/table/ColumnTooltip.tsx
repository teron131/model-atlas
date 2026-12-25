/** Column header tooltips: when a header's card opens and closes, and the card itself, placed under its header or above it so it never covers the header row, or beside the list a row belongs to so it covers none of the list, widened for an inequality graph or a weights map, with benchmark headers handed to their own body and a blended price's token mix drawn as a bar. */

import {
  type FocusEvent,
  type MouseEvent,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type {
  ModelAtlasColumnTooltipNestedSection,
  ModelAtlasColumnTooltipRow,
  ModelAtlasColumnTooltipSectionItem,
} from "../../../src/model-atlas/config/tooltips";
import { clamp } from "../../../src/model-atlas/math-utils";
import { DomainChip } from "../../shared/DomainShares";
import { BenchmarkDetails, BenchmarkHeading } from "./BenchmarkTooltip";
import { scoreMetricColumns } from "./Columns";
import { ColumnWeightsMap } from "./ColumnWeightsMap";
import { InequalityGraph, layoutInequalityGraph } from "./InequalityGraph";
import type { DashboardColumnTooltip } from "./tooltips";

const viewportMargin = 18;
const tooltipMaxWidth = 360;
// The card's 13px side padding and 1px border on each side.
const tooltipInset = 28;
const headerGap = 12;
// A weights map takes a card this wide where the screen leaves room for it.
const weightsWidth = 520;
// A benchmark's card gives its edge room to fall; beside a list it narrows to the usual width before it gives up that place.
const benchmarkWidth = 460;
// A benchmark name is a dedicated target. Sortable headers wait longer so a click needn't open their card.
const openDelayMs = { beside: 320, under: 800 };
// A card stays live this long after its header loses the pointer, enough for the pointer to cross the gap into it.
const leaveGraceMs = 100;
// The `.leaving` fade in tooltip.css.
const fadeOutMs = 400;

/** A header's card goes under it, and a list row's beside the list, so moving on to the next header or row never crosses the card. */
type CardSide = "under" | "beside";

/** The edges on screen a card is placed against, and the side it takes: a header's own edges, or a row's top and bottom with its list's left and right. */
type CardAnchor = { left: number; right: number; top: number; bottom: number; side: CardSide };

/** `maxHeight` is set only when the card is taller than the room on its side. */
type Placement = { left: number; top: number; maxHeight: number | undefined };

type Phase = "visible" | "leaving";

/** `list` is the list a row belongs to, which a card set beside takes its left and right from. */
export type TooltipHandler<TKey extends string = string> = (
  event: MouseEvent<Element> | FocusEvent<Element>,
  key: TKey,
  list?: Element,
) => void;

/** A header passes its event as the pointer or focus leaves it; a scroll ends whichever card is showing, so it passes none. */
export type TooltipEnd = (event?: MouseEvent<Element> | FocusEvent<Element>) => void;

/** Times a header's card: it opens once the pointer rests on its header, at once for keyboard focus, a click, a touch screen's tap, or while another card is showing, and on leaving stays live briefly so the pointer can move into it before it fades. A finger never leaves a card as a pointer does, so its next press outside closes it. */
function useColumnTooltip<TKey extends string>(hasTooltip: (key: TKey) => boolean, side: CardSide) {
  const [tooltip, setTooltip] = useState<{ key: TKey; anchor: CardAnchor; phase: Phase } | null>(
    null,
  );
  const showing = useRef(false);
  const held = useRef(false);
  const asked = useRef<Element | null>(null);
  const timer = useRef<number | null>(null);

  useLayoutEffect(() => {
    showing.current = tooltip != null;
    if (tooltip == null) held.current = false;
  }, [tooltip]);
  useEffect(() => () => cancel(timer), []);

  const show = useCallback<TooltipHandler<TKey>>(
    (event, key, list) => {
      const header = event.currentTarget;
      const isFocus = event.type === "focus";
      // A mouse click focuses its button too, so focus opens a card only when it came from the keyboard.
      if (!hasTooltip(key) || (isFocus && !header.matches(":focus-visible"))) {
        return;
      }
      asked.current = header;
      const open = () =>
        setTooltip({ key, phase: "visible", anchor: cardAnchor(header, side, list) });
      if (isFocus || event.type === "click" || showing.current || !canHover()) {
        cancel(timer);
        open();
      } else {
        schedule(timer, openDelayMs[side], open);
      }
    },
    [hasTooltip, side],
  );

  const end = useCallback<TooltipEnd>((event) => {
    // A press moves the focus after the pointer: into a card from its own header, or to the next header from the last one, whose card has already given way. Neither may close the card in use.
    if (held.current || (event != null && event.currentTarget !== asked.current)) return;
    if (!showing.current) {
      cancel(timer);
      return;
    }
    schedule(timer, leaveGraceMs, () => {
      setTooltip((current) => current && { ...current, phase: "leaving" });
      schedule(timer, fadeOutMs, () => setTooltip(null));
    });
  }, []);

  // A leaving card ignores the pointer, so only a live one can be held.
  const hold = useCallback(() => {
    held.current = true;
    cancel(timer);
  }, []);
  const release = useCallback(() => {
    held.current = false;
    end();
  }, [end]);

  const open = tooltip != null;
  useEffect(() => {
    if (!open) return;
    const pressOutside = (event: PointerEvent) => {
      const inside = (event.target as Element).closest(".column-tooltip") != null;
      if (event.pointerType !== "mouse" && !inside) release();
    };
    document.addEventListener("pointerdown", pressOutside);
    return () => document.removeEventListener("pointerdown", pressOutside);
  }, [open, release]);

  /** Closes the card at once, for when what it describes leaves the screen without the pointer or focus leaving it first. */
  const close = useCallback(() => {
    cancel(timer);
    setTooltip(null);
  }, []);

  return { tooltip, show, end, hold, release, close };
}

/** The cards of a view's headers: `card` is the one showing, for the view to render, and a header `hasCard` turns away never opens one. */
export function useHeaderCards<TKey extends string>(
  content: (key: TKey) => DashboardColumnTooltip | undefined,
  hasCard: (key: TKey) => boolean = everyKey,
) {
  return useCards(content, hasCard, "under");
}

/**
 * The cards of a list's rows, as `useHeaderCards` for headers: `show` takes the list as its third argument to place the card beside it.
 * Compact sheets render the same content inline and use the same open key for Escape and row highlighting.
 */
export function useRowCards<TKey extends string>(
  content: (key: TKey) => DashboardColumnTooltip | undefined,
) {
  return useCards(content, everyKey, "beside");
}

function useCards<TKey extends string>(
  content: (key: TKey) => DashboardColumnTooltip | undefined,
  hasCard: (key: TKey) => boolean,
  side: CardSide,
) {
  const { tooltip, show, end, hold, release, close } = useColumnTooltip<TKey>(hasCard, side);
  const open = tooltip?.key;
  const shown = useMemo(() => (open == null ? undefined : content(open)), [content, open]);
  const card =
    tooltip == null || shown == null ? null : (
      <ColumnTooltip
        content={shown}
        anchor={tooltip.anchor}
        phase={tooltip.phase}
        onMouseEnter={hold}
        onMouseLeave={release}
      />
    );
  return { open, show, end, close, card, content: shown };
}

function ColumnTooltip({
  content,
  anchor,
  phase,
  onMouseEnter,
  onMouseLeave,
}: {
  content: DashboardColumnTooltip;
  anchor: CardAnchor;
  phase: Phase;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<(Placement & { anchor: CardAnchor }) | null>(null);
  // Until it is placed for this header, the card renders unconstrained below it so the effect measures its full height.
  const position: Placement =
    placement?.anchor === anchor
      ? placement
      : { left: centredLeft(anchor), top: anchor.bottom + headerGap, maxHeight: undefined };
  const hasRows = (content.rows?.length ?? 0) > 0;
  const hasSections = (content.sections?.length ?? 0) > 0;
  const graphLayout = useMemo(
    () => (content.graph == null ? null : layoutInequalityGraph(content.graph)),
    [content.graph],
  );
  const availableWidth = window.innerWidth - viewportMargin * 2;
  const tooltipWidth = Math.min(
    Math.max(
      tooltipMaxWidth,
      (graphLayout?.width ?? 0) + tooltipInset,
      content.weights == null ? 0 : weightsWidth,
      content.benchmark == null ? 0 : benchmarkCardWidth(anchor),
    ),
    availableWidth,
  );

  useLayoutEffect(() => {
    const card = tooltipRef.current;
    if (card != null) {
      setPlacement({ anchor, ...placeCard(anchor, card.offsetWidth, card.offsetHeight) });
    }
  }, [anchor]);

  return (
    <div
      className={`column-tooltip visible${phase === "leaving" ? " leaving" : ""}${graphLayout != null || content.benchmark != null || content.weights != null ? " has-graph" : ""}`}
      data-card={content.benchmark == null ? undefined : "benchmark"}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      ref={tooltipRef}
      role="tooltip"
      style={{
        left: position.left,
        top: position.top,
        maxHeight: position.maxHeight,
        width: tooltipWidth,
      }}
    >
      {content.benchmark != null ? (
        <>
          <BenchmarkHeading title={content.title} facts={content.benchmark} />
          <BenchmarkDetails title={content.title} body={content.body} facts={content.benchmark} />
        </>
      ) : (
        <>
          <div className="column-tooltip-title">
            {content.domain != null && <DomainChip domain={content.domain} />}
            {content.title}
          </div>
          <p className="column-tooltip-body">{content.body}</p>
        </>
      )}
      {content.scoreLegend && (
        <div className="score-legend">
          {scoreMetricColumns.map(({ key, icon, name }) => (
            <span key={key}>
              {icon}
              {name}
            </span>
          ))}
        </div>
      )}
      {content.weights != null && (
        <>
          <div className="column-tooltip-rule" />
          <ColumnWeightsMap weights={content.weights} width={tooltipWidth - tooltipInset} />
        </>
      )}
      {content.mix != null && (
        <>
          <div className="column-tooltip-rule" />
          <BlendMixBar mix={content.mix} />
        </>
      )}
      {graphLayout != null ? (
        <>
          <InequalityGraph layout={graphLayout} />
          {hasRows && (
            <p className="column-tooltip-details">
              {content.rows?.map(([label, value]) => (
                <span key={`${label}:${value}`}>
                  <span className="column-tooltip-label">{label}</span> {value}
                </span>
              ))}
            </p>
          )}
        </>
      ) : (
        <>
          {(hasRows || hasSections) && <div className="column-tooltip-rule" />}
          {hasRows && (
            <div className="column-tooltip-rows">
              {content.rows?.map(([label, value]) => (
                <TooltipRow key={`${label}:${value}`} label={label} value={value} />
              ))}
            </div>
          )}
          {hasSections && (
            <div className="column-tooltip-sections">
              {content.sections?.map((section) => (
                <div className="column-tooltip-section" key={section.title}>
                  {section.hideTitle !== true && (
                    <TooltipSectionTitle title={section.title} weight={section.weight} />
                  )}
                  <TooltipSectionRows items={section.rows} />
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const mixFormat = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 2 });

/** Every token of the mix in one bar, nearly all cache reads, with the small remainder drawn out to full width beneath so new input and output read at a legible size. */
function BlendMixBar({ mix }: { mix: NonNullable<DashboardColumnTooltip["mix"]> }) {
  const rest = mix.new_input + mix.output;
  return (
    <div className="blend-mix">
      <div className="blend-mix-legend">
        <span>
          Cache read <span className="blend-mix-value">{mixFormat.format(1 - rest)}</span>
        </span>
        <span className="blend-mix-value">{mixFormat.format(rest)}</span>
      </div>
      <div className="blend-mix-bar" aria-hidden>
        <span className="blend-mix-cache" style={{ flexGrow: 1 - rest }} />
        <span className="blend-mix-input" style={{ flexGrow: mix.new_input }} />
        <span className="blend-mix-output" style={{ flexGrow: mix.output }} />
      </div>
      <svg className="blend-mix-zoom" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden>
        <polygon points={`${(1 - rest) * 100},0 100,0 100,10 0,10`} />
      </svg>
      {/* Grow factors summing below 1 hand out only that fraction of the free space, so the remainder's shares are scaled to fill the bar. */}
      <div className="blend-mix-bar blend-mix-rest" aria-hidden>
        <span className="blend-mix-input" style={{ flexGrow: mix.new_input / rest }} />
        <span className="blend-mix-output" style={{ flexGrow: mix.output / rest }} />
      </div>
      <div className="blend-mix-legend">
        <span className="blend-mix-key blend-mix-input-key">
          New input <span className="blend-mix-value">{mixFormat.format(mix.new_input)}</span>
        </span>
        <span className="blend-mix-key blend-mix-output-key">
          Output <span className="blend-mix-value">{mixFormat.format(mix.output)}</span>
        </span>
      </div>
    </div>
  );
}

export function canHover() {
  return window.matchMedia("(hover: hover)").matches;
}

function schedule(timer: RefObject<number | null>, delayMs: number, run: () => void) {
  cancel(timer);
  timer.current = window.setTimeout(() => {
    timer.current = null;
    run();
  }, delayMs);
}

function cancel(timer: RefObject<number | null>) {
  if (timer.current != null) {
    window.clearTimeout(timer.current);
    timer.current = null;
  }
}

// A row whose key has no card resolves to none in `content`, so every row may ask.
function everyKey(): boolean {
  return true;
}

function cardAnchor(element: Element, side: CardSide, list: Element = element): CardAnchor {
  const { top, bottom } = element.getBoundingClientRect();
  const { left, right } = list.getBoundingClientRect();
  return { left, right, top, bottom, side };
}

// The widest card that fits on each side of a list.
function roomBeside({ left, right }: CardAnchor) {
  const taken = headerGap + viewportMargin;
  return { left: left - taken, right: window.innerWidth - right - taken };
}

// A header's card has the whole window, and a row's the wider side of its list.
function benchmarkCardWidth(anchor: CardAnchor): number {
  if (anchor.side === "under") return benchmarkWidth;
  const room = roomBeside(anchor);
  return Math.min(benchmarkWidth, Math.max(room.left, room.right));
}

// Where a card of the usual width starts when centred on its anchor.
function centredLeft(anchor: CardAnchor): number {
  const width = Math.min(tooltipMaxWidth, window.innerWidth - viewportMargin * 2);
  return (anchor.left + anchor.right) / 2 - width / 2;
}

/**
 * A row's card goes beside its list, level with the row's top, on the right where it fits and otherwise on the left, moved up as far as the window needs to show it whole.
 * A header's card, and a row's on a screen with room on neither side, goes under its anchor, or above it when it doesn't fit below and more of it fits above, so it never covers the header row.
 * A card taller than its room scrolls.
 */
function placeCard(anchor: CardAnchor, width: number, height: number): Placement {
  if (anchor.side === "beside") {
    const room = roomBeside(anchor);
    const fitsRight = width <= room.right;
    if (fitsRight || width <= room.left) {
      const tallest = window.innerHeight - viewportMargin * 2;
      return {
        left: fitsRight ? anchor.right + headerGap : anchor.left - headerGap - width,
        top: clamp(anchor.top, viewportMargin, viewportMargin + Math.max(0, tallest - height)),
        maxHeight: height > tallest ? tallest : undefined,
      };
    }
  }
  const left = clamp(
    centredLeft(anchor),
    viewportMargin,
    window.innerWidth - width - viewportMargin,
  );
  const below = anchor.bottom + headerGap;
  const roomBelow = window.innerHeight - viewportMargin - below;
  const roomAbove = anchor.top - headerGap - viewportMargin;
  if (height <= roomBelow || roomBelow >= roomAbove) {
    return { left, top: below, maxHeight: height > roomBelow ? roomBelow : undefined };
  }
  return {
    left,
    top: anchor.top - headerGap - Math.min(height, roomAbove),
    maxHeight: height > roomAbove ? roomAbove : undefined,
  };
}

function TooltipSectionRows({ items }: { items: readonly ModelAtlasColumnTooltipSectionItem[] }) {
  return items.map((item) =>
    isTooltipRow(item) ? (
      <TooltipRow key={`${item[0]}:${item[1]}`} label={item[0]} value={item[1]} />
    ) : (
      <TooltipNestedSection key={item.title} section={item} />
    ),
  );
}

function TooltipNestedSection({ section }: { section: ModelAtlasColumnTooltipNestedSection }) {
  return (
    <div className="column-tooltip-nested-section">
      <TooltipSectionTitle title={section.title} weight={section.weight} />
      <div className="column-tooltip-nested-body">
        <TooltipSectionRows items={section.rows} />
      </div>
    </div>
  );
}

function TooltipSectionTitle({ title, weight }: { title: string; weight?: string }) {
  return (
    <div className="column-tooltip-section-title">
      <span className="column-tooltip-section-label">{title}</span>
      {weight != null && <span className="column-tooltip-section-weight">{weight}</span>}
    </div>
  );
}

function isTooltipRow(
  item: ModelAtlasColumnTooltipSectionItem,
): item is ModelAtlasColumnTooltipRow {
  return Array.isArray(item);
}

function TooltipRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="column-tooltip-row">
      <span className="column-tooltip-label">{label}</span>
      <span className="column-tooltip-value">{value}</span>
    </div>
  );
}
