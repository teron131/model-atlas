"use client";

/** The URL selects a model and an optional comparison partner. Benchmark cards open beside the sheet on wide screens and within the results on phones. */

import { ArrowLeftRight, Columns2, X } from "lucide-react";
import {
  type CSSProperties,
  memo,
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { ModelAtlasPayload } from "../../../src/model-atlas/stats/types";
import { useMediaQuery } from "../../shared/use-media-query";
import { CaptureButton } from "../capture/CaptureButton";
import { ARTIFACT_WIDTH, WIDE_ARTIFACT_WIDTH } from "../capture/png";
import { CopyDashboardLink } from "../CopyDashboardLink";
import { redrawPlotsForCapture } from "../graphs/use-chart-layout";
import { fadeIn } from "../shared/motion";
import { providerDisplayName } from "../shared/provider-theme";
import { ProviderLogo } from "../shared/ProviderLogo";
import type { TableColumnKey } from "../table/column-registry";
import { useRowCards } from "../table/ColumnTooltip";
import { columnCard } from "../table/tooltips";
import { useUrlState } from "../use-url-state";
import { BenchmarkComparison } from "./BenchmarkComparison";
import { ChangeHistory, MODEL_SHEET_CHANGES_ID } from "./ChangeHistory";
import { CompareSearch } from "./CompareSearch";
import {
  comparedNames,
  entryEffort,
  familyName,
  type SheetEntry,
  useSheetEntries,
} from "./entries";
import { FrontierInset } from "./FrontierInset";
import {
  closeModelSheet,
  compareModelSheet,
  dismissModelSheet,
  MODEL_SHEET_CHANGES_REQUESTED,
  modelSheetOpenedSince,
  openModelSheet,
  swapModelSheetSides,
  takeModelSheetChangesRequest,
  unpinModelSheet,
} from "./open";
import { ReasoningEffort } from "./ReasoningEffort";
import { type BenchmarkCards, BenchmarkEvidence, Facts, Resources, Scores } from "./Sections";

import styles from "./model-sheet.module.css";

// How far the evidence scrolls before a phone's head folds to one line.
const HEAD_FOLD_SCROLL = 8;
// Where the stylesheet gives the sheet the whole screen.
const FULL_SCREEN_SHEET = "(max-width: 600px)";
// A phone's sheet closes once its head is pulled down this far, in pixels, or is let go moving this fast, in pixels per millisecond.
const PULL_DISTANCE = 110;
const PULL_SPEED = 0.6;

/**
 * Render the sheet named by the URL over the dashboard, measuring each model against the same display population as the leaderboard: collapsed models for a model, every reasoning variant for a variant.
 *
 * The sheet is non-modal, so another row or star can switch it in place.
 * A closed sheet stays on screen, inert, until it has slid away.
 * Opening from elsewhere moves focus to its heading; closing returns focus to whatever opened it.
 * A pinned model takes the left column and the opened model the right, so choosing other models, from the head's search or anywhere on the page, keeps comparing against the pin.
 */
export const ModelSheet = memo(function ModelSheet({
  payload,
}: {
  payload: ModelAtlasPayload | null;
}) {
  const [linkedModel] = useUrlState("model");
  const [linkedEffort] = useUrlState("effort");
  const [linkedCompare] = useUrlState("compare");
  const [linkedCompareEffort] = useUrlState("compare-effort");
  const linked = useMemo(
    () =>
      linkedModel == null
        ? null
        : {
            modelKey: linkedModel,
            effort: linkedEffort,
            compareKey: linkedCompare,
            compareEffort: linkedCompareEffort,
          },
    [linkedModel, linkedEffort, linkedCompare, linkedCompareEffort],
  );
  // The models on screen, which outlast their link while the sheet leaves.
  const [shown, setShown] = useState(linked);
  if (linked != null && linked !== shown) setShown(linked);
  const { modelKey, effort, compareKey, compareEffort } = linked ?? shown ?? NOTHING_SHOWN;
  const sheetRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const open = linked != null && payload != null;
  const leaving = linked == null && shown != null;
  const { opened, pinned } = useSheetEntries(payload, modelKey, effort, compareKey, compareEffort);
  const target = modelKey == null ? null : `${modelKey}\u0000${effort ?? ""}`;
  const found = opened != null;
  // A card's coverage and field are taken over the population the sheet measures its model against.
  const benchmarkCard = useCallback(
    (key: TableColumnKey) =>
      opened == null
        ? undefined
        : columnCard(
            key,
            payload,
            opened.rows.map((row) => row.model),
            opened.effort == null ? "models" : "variants",
          ),
    [payload, opened],
  );
  const rowCards = useRowCards(benchmarkCard);
  const inlineCards = useMediaQuery("(max-width: 720px)");
  const closeCard = rowCards.close;
  const cardScrollTop = useRef(0);

  useLayoutEffect(closeCard, [
    closeCard,
    open,
    inlineCards,
    found,
    target,
    compareKey,
    compareEffort,
  ]);

  // Expanding another benchmark can collapse a tall card above it, so measure the row after both changes.
  useLayoutEffect(() => {
    if (!inlineCards || rowCards.open == null) return;
    const sheet = sheetRef.current;
    const head = headRef.current;
    const row = sheet?.querySelector(`.${styles.benchmarks} > li[data-open]`);
    if (!sheet || !head || !row) return;
    const box = row.getBoundingClientRect();
    const top = head.getBoundingClientRect().bottom;
    if (box.top < top || box.bottom > sheet.getBoundingClientRect().bottom) {
      sheet.scrollTop += box.top - top;
    }
  }, [inlineCards, rowCards.open]);

  // Only switching models resets the sheet. Changing effort keeps the curve and its controls in view.
  // A model chosen outside the sheet takes focus into it and remembers the opener; choices inside the sheet keep their own focus.
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!open || !found || sheet == null) return;
    sheet.scrollTo({ top: 0 });
    sheet.querySelectorAll(`.${styles.identity}, .${styles.body}`).forEach((part) => fadeIn(part));
    const active = document.activeElement;
    if (active instanceof HTMLElement && sheet.contains(active)) return;
    returnFocusRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    headingRef.current?.focus({ preventScroll: true });
  }, [open, modelKey, found]);

  // A Change cell's jump follows the scroll to the top above.
  useLayoutEffect(() => {
    if (!found) return;
    let release = () => {};
    let frame = 0;
    const jump = () => {
      release();
      if (sheetRef.current) release = holdChangesInView(sheetRef.current);
    };
    if (takeModelSheetChangesRequest()) jump();
    // A request for the model already shown changes no URL, so it arrives as an event; waiting a frame lets a request that switches models reach this effect first.
    const request = () => {
      frame = requestAnimationFrame(() => {
        if (takeModelSheetChangesRequest()) jump();
      });
    };
    window.addEventListener(MODEL_SHEET_CHANGES_REQUESTED, request);
    return () => {
      window.removeEventListener(MODEL_SHEET_CHANGES_REQUESTED, request);
      cancelAnimationFrame(frame);
      release();
    };
  }, [target, found]);

  // Closing by button, Escape, or Back returns focus to the sheet's opener.
  useLayoutEffect(() => {
    if (open) return;
    const opener = returnFocusRef.current;
    returnFocusRef.current = null;
    const active = document.activeElement;
    if (
      opener?.isConnected &&
      (active == null || active === document.body || sheetRef.current?.contains(active))
    ) {
      opener.focus({ preventScroll: true });
    }
  }, [open]);

  // Leaving is the stylesheet's transition, from wherever a pull left the sheet; with none to wait for, as with reduced motion, the sheet goes at once.
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!leaving || sheet == null) return;
    letGo(sheet);
    let left = false;
    void Promise.allSettled(sheet.getAnimations().map(({ finished }) => finished)).then(() => {
      if (!left) setShown(null);
    });
    return () => {
      left = true;
    };
  }, [leaving]);
  const pull = usePullToClose(sheetRef);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const typing =
        event.target instanceof HTMLElement &&
        event.target.matches("input, textarea, select") &&
        !sheetRef.current?.contains(event.target);
      if (typing || document.querySelector(":popover-open") != null) return;
      if (rowCards.open != null) {
        closeCard();
        return;
      }
      closeModelSheet();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open, rowCards.open, closeCard]);

  // A click elsewhere on the page hides the sheet but keeps a pinned model; Escape and the close button let it go.
  useEffect(() => {
    if (!open) return;
    const dismissOnClickElsewhere = (event: MouseEvent) => {
      // The click's path is read as it was dispatched: a control that its own click removes, such as the one that ends a comparison, has left the sheet by now.
      if (sheetRef.current != null && event.composedPath().includes(sheetRef.current)) return;
      // Openers act anywhere along the click's path, the sky's on the window itself, so decide once the click has finished.
      window.setTimeout(() => {
        if (!modelSheetOpenedSince(event.timeStamp)) dismissModelSheet();
      });
    };
    document.addEventListener("click", dismissOnClickElsewhere);
    return () => document.removeEventListener("click", dismissOnClickElsewhere);
  }, [open]);

  if (payload == null || modelKey == null) return null;
  if (opened == null) {
    return (
      <aside
        ref={sheetRef}
        className={styles.sheet}
        data-leaving={leaving || undefined}
        inert={leaving}
        role="dialog"
        aria-modal="false"
        aria-labelledby="model-sheet-title"
      >
        <header className={styles.head} {...pull}>
          <div className={styles.headControls}>
            <h2 id="model-sheet-title" ref={headingRef} tabIndex={-1} className={styles.name}>
              Model not found
            </h2>
            <div className={styles.actions}>
              <CloseButton />
            </div>
          </div>
        </header>
        <p className={styles.notice}>
          {modelKey}
          {effort == null ? "" : ` (${effort})`} is not in the current snapshot.
        </p>
      </aside>
    );
  }

  // A pin naming the opened model itself waits for another model before the sheet splits.
  const comparing = pinned != null && pinned.row !== opened.row;
  const entries = comparing ? [pinned, opened] : [opened];
  const cards: BenchmarkCards = inlineCards
    ? {
        open: rowCards.open,
        content: rowCards.content,
        toggle: (event, key) => {
          if (rowCards.open === key) closeCard();
          else rowCards.show(event, key);
        },
      }
    : {
        open: rowCards.open,
        show: (event, key) => {
          const sheet = sheetRef.current!;
          cardScrollTop.current = sheet.scrollTop;
          rowCards.show(event, key, sheet);
        },
        end: rowCards.end,
      };
  const captureTitle = comparing
    ? comparedNames([pinned, opened]).join(" vs ")
    : familyName(opened);
  // The image is a wide card for sharing, laid out in columns rather than the panel's single tall column.
  const capture = (
    <CaptureButton
      targetRef={sheetRef}
      title={captureTitle}
      kind="sheet"
      captureWidth={comparing ? WIDE_ARTIFACT_WIDTH : ARTIFACT_WIDTH}
      onStaged={(card, sheet) => {
        clearCopiedLabelColumn(card);
        redrawPlotsForCapture(card, sheet);
      }}
    />
  );
  return (
    <aside
      ref={sheetRef}
      className={styles.sheet}
      data-compare={comparing || undefined}
      data-leaving={leaving || undefined}
      inert={leaving}
      role="dialog"
      aria-modal="false"
      aria-labelledby={
        comparing ? "model-sheet-pinned-title model-sheet-title" : "model-sheet-title"
      }
      style={{ "--sheet-entries": entries.length } as CSSProperties}
      onScroll={(event) => {
        const { scrollTop } = event.currentTarget;
        // Tabbing to a row brings it into view before focus opens the card, but its scroll event arrives afterwards.
        if (!inlineCards && scrollTop !== cardScrollTop.current) closeCard();
        if (headRef.current != null) foldHead(headRef.current, scrollTop);
      }}
    >
      <header ref={headRef} className={styles.head} {...pull}>
        {/* One row of controls opens the head in every state, so the compare search is where a reader looks first and stays there once a comparison is up; the image leaves the row out. */}
        <div className={styles.headControls} data-capture-exclude>
          <CompareSearch
            kept={pinned ?? opened}
            partner={comparing ? opened : undefined}
            models={payload.models}
            onPick={(model) => (pinned == null ? compareModelSheet(model) : openModelSheet(model))}
          />
          {comparing ? (
            <button
              type="button"
              className="dashboard-action-button"
              aria-label="Swap sides"
              title="Swap sides, so the search replaces the other model"
              onClick={swapModelSheetSides}
            >
              <ArrowLeftRight aria-hidden="true" />
            </button>
          ) : null}
          {compareKey == null ? null : (
            <button
              type="button"
              className={`selection-choice ${styles.compareToggle}`}
              aria-pressed="true"
              title="Stop comparing"
              onClick={unpinModelSheet}
            >
              <Columns2 aria-hidden="true" />
              <span>Compare</span>
            </button>
          )}
          <div className={styles.actions}>
            {capture}
            <CopyDashboardLink />
            <CloseButton />
          </div>
        </div>
        {comparing ? <SheetIdentity entry={pinned} titleId="model-sheet-pinned-title" /> : null}
        <SheetIdentity entry={opened} titleId="model-sheet-title" headingRef={headingRef} />
        {compareKey != null && pinned == null ? (
          <p className={styles.pinNote} role="status" data-capture-exclude>
            {compareKey} is set to compare but is not in the current snapshot.
          </p>
        ) : null}
      </header>

      <div className={styles.body}>
        <Facts entries={entries} />
        <Scores entries={entries} />
        <Resources entries={entries} />
        <FrontierInset population={opened.rows} entries={entries} />
        {entries.some((entry) => entry.variants.length > 1) ? (
          <ReasoningEffort entries={entries} />
        ) : null}
        {comparing ? (
          <BenchmarkComparison entries={[pinned, opened]} cards={cards} />
        ) : (
          <BenchmarkEvidence entry={opened} cards={cards} />
        )}
        {!comparing && opened.row.model.latest_change ? (
          <ChangeHistory
            change={opened.row.model.latest_change}
            effort={entryEffort(opened)}
            key={`${opened.row.model.id}\u0000${entryEffort(opened)}`}
            model={opened.row.model}
          />
        ) : null}
      </div>
      {!inlineCards && rowCards.card}
    </aside>
  );
});

const NOTHING_SHOWN = { modelKey: null, effort: null, compareKey: null, compareEffort: null };

/** Lets a phone's reader pull the full-screen sheet down by its head to close it, as a native sheet does; a shorter, slower pull lets it spring back. */
function usePullToClose(sheetRef: RefObject<HTMLElement | null>) {
  const pull = useRef<{ from: number; y: number; at: number; speed: number } | null>(null);
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      const control = (event.target as Element).closest("button, a, input, [role=listbox]");
      if (event.pointerType !== "touch" || !event.isPrimary || control != null) return;
      if (!window.matchMedia(FULL_SCREEN_SHEET).matches) return;
      pull.current = { from: event.clientY, y: event.clientY, at: event.timeStamp, speed: 0 };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const { current } = pull;
      const sheet = sheetRef.current;
      if (current == null || sheet == null || !event.isPrimary) return;
      const { clientY: y, timeStamp: at } = event;
      if (at > current.at) current.speed = (y - current.y) / (at - current.at);
      Object.assign(current, { y, at });
      sheet.setAttribute("data-pulled", "");
      sheet.style.translate = `0 ${Math.max(0, y - current.from)}px`;
    },
    onPointerUp() {
      const { current } = pull;
      pull.current = null;
      if (current == null || sheetRef.current == null) return;
      const distance = current.y - current.from;
      // The sheet leaves from where the pull left it, so only a sheet that stays is let go here.
      if (distance > PULL_DISTANCE || (distance > 0 && current.speed > PULL_SPEED))
        closeModelSheet();
      else letGo(sheetRef.current);
    },
    onPointerCancel() {
      pull.current = null;
      if (sheetRef.current != null) letGo(sheetRef.current);
    },
  };
}

/** Hands a pulled sheet's place back to the stylesheet, whose transition carries it on from there. */
function letGo(sheet: HTMLElement) {
  sheet.removeAttribute("data-pulled");
  sheet.style.removeProperty("translate");
}

/** Staging copies the sheet's resolved custom properties onto the card, a phone's narrower label column among them; the card drops that column to take its own, so a phone-saved image keeps a desktop one's labels whole. */
function clearCopiedLabelColumn(card: HTMLElement) {
  card.style.removeProperty("--sheet-label");
  card.style.removeProperty("--sheet-columns");
}

/** Marks the head folded once the evidence scrolls; the height a phone's folded head gives up stays as its margin, so the evidence never jumps as it folds or unfolds. */
function foldHead(head: HTMLElement, scrollTop: number) {
  const folded = scrollTop > HEAD_FOLD_SCROLL;
  if (folded === head.hasAttribute("data-folded")) return;
  if (!folded) {
    head.removeAttribute("data-folded");
    head.style.removeProperty("--head-fold");
    return;
  }
  const open = head.offsetHeight;
  head.setAttribute("data-folded", "");
  head.style.setProperty("--head-fold", `${open - head.offsetHeight}px`);
}

function SheetIdentity({
  entry,
  titleId,
  headingRef,
}: {
  entry: SheetEntry;
  titleId: string;
  headingRef?: RefObject<HTMLHeadingElement | null>;
}) {
  const model = entry.row.model;
  // A no-break space holds the separator to the publisher, so a narrow column wraps after it rather than leaving it alone on a line.
  const view =
    entry.effort != null
      ? `\u00a0· ${entry.effort} effort`
      : entry.variants.length > 1
        ? "\u00a0· Best effort"
        : "";
  return (
    <div className={styles.identity}>
      <ProviderLogo model={model} />
      <div>
        <p className={styles.kicker}>
          {providerDisplayName(model)}
          {view}
        </p>
        <h2 id={titleId} ref={headingRef} tabIndex={-1} className={styles.name}>
          {familyName(entry)}
        </h2>
        {model.id ? <p className={styles.slug}>{model.id}</p> : null}
      </div>
    </div>
  );
}

function CloseButton() {
  return (
    <button
      type="button"
      className="dashboard-action-button"
      aria-label="Close model sheet"
      title="Close"
      onClick={closeModelSheet}
    >
      <X aria-hidden="true" />
    </button>
  );
}

// The body's top padding, so a section jumped to sits below the pinned identity where the first section does.
const SECTION_CLEARANCE_PX = 18;

// Input by which the reader takes over the sheet's scrolling from a jump.
const READER_INPUTS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/**
 * Bring the Changes heading just below the pinned identity, as a link to a page heading would, and keep it there until the reader takes over; returns the hold's release.
 * A browser holds a page's linked heading the same way while the page settles: here the sheet's plots measure themselves after it opens, which moves the heading.
 */
function holdChangesInView(sheet: HTMLElement): () => void {
  const heading = sheet.querySelector(`#${MODEL_SHEET_CHANGES_ID}`);
  const head = sheet.querySelector("header");
  const body = heading?.closest(`.${styles.body}`);
  // A comparison has no Changes section.
  if (heading == null || head == null || body == null) return () => {};
  const place = () =>
    sheet.scrollTo({
      top:
        sheet.scrollTop +
        heading.getBoundingClientRect().top -
        sheet.getBoundingClientRect().top -
        head.offsetHeight -
        SECTION_CLEARANCE_PX,
    });
  const hold = new ResizeObserver(place);
  const release = () => {
    hold.disconnect();
    for (const type of READER_INPUTS) sheet.removeEventListener(type, release);
  };
  place();
  hold.observe(body);
  for (const type of READER_INPUTS) sheet.addEventListener(type, release, { passive: true });
  return release;
}
