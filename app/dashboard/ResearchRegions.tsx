"use client";

/** The dashboard's research regions: the pinned rail that indexes them and follows the reader, the frame each region opens with, the chart a stacked region shows, and the hold on the reader's place while a switch changes the page's height. */

import { ArrowDown } from "lucide-react";
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { clamp01 } from "../../src/model-atlas/math-utils";
import { CaptureButton } from "./capture/CaptureButton";
import { ARTIFACT_WIDTH } from "./capture/png";
import { CopyDashboardLink } from "./CopyDashboardLink";
import { SectionReading } from "./graphs/ChartReadout";
import { redrawPlotsForCapture } from "./plot/use-chart-layout";
import {
  isStackedRegion,
  REGION_CHARTS,
  type RegionChartKey,
  regionElement,
  RESEARCH_REGION_IDS,
  type ResearchRegionId,
  researchRegionLabel,
  type StackedRegionId,
} from "./research-index";
import { fadeIn } from "./shared/motion";
import {
  type DashboardSection,
  type DashboardUrlPatch,
  type DashboardUrlState,
  readDashboardUrl,
  sectionRegion,
} from "./url-state";
import { replaceDashboardUrl, showDashboardSection, useUrlState } from "./use-url-state";

import styles from "./research-regions.module.css";

// How long a switched chart may keep changing height as its plots measure themselves and its rows render.
const SWITCH_SETTLE_MS = 600;
// The journey track starts and ends this far inside the first and last region links.
const JOURNEY_INSET = 13;

/**
 * The rail pins to the viewport top so the region index and the global controls in `children` stay reachable from any region.
 * Its height is published as `--dashboard-rail-height` on its parent, so region anchors and the leaderboard's pinned header clear it.
 */
export function ResearchRail({ children }: { children: ReactNode }) {
  const railRef = useRef<HTMLElement>(null);
  const indexRef = useRef<HTMLElement>(null);
  const [currentRegion, placeAgain] = useCurrentResearchRegion(railRef, indexRef);

  useLayoutEffect(() => {
    const rail = railRef.current;
    const atlas = rail?.parentElement;
    if (!rail || !atlas) return;
    const measure = () => {
      atlas.style.setProperty(
        "--dashboard-rail-height",
        `${Math.ceil(rail.getBoundingClientRect().height)}px`,
      );
      placeAgain();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    return () => {
      observer.disconnect();
      atlas.style.removeProperty("--dashboard-rail-height");
    };
  }, [placeAgain]);

  return (
    <section ref={railRef} className={styles.rail} aria-label="Global view">
      <div className={styles.bar}>
        <nav ref={indexRef} className={styles.index} aria-label="Dashboard sections">
          <span className={styles.journeyStar} aria-hidden="true" />
          {RESEARCH_REGION_IDS.map((id) => (
            <RegionLink
              key={id}
              id={id}
              rail={{ current: id === currentRegion, onChange: placeAgain }}
            />
          ))}
        </nav>
        {children}
      </div>
    </section>
  );
}

// A region's section: a stacked region's is its shown chart, a link to it reading `/duels`, and every other region's is its id.
function useRegionSection(id: ResearchRegionId): DashboardSection {
  const shown: Record<StackedRegionId, DashboardSection> = {
    leaderboard: useUrlState("leaderboard-chart")[0],
    pareto: useUrlState("pareto-chart")[0],
  };
  return isStackedRegion(id) ? shown[id] : id;
}

/** The chart a stacked region shows. Choosing one moves the address to it in place, without a history entry, so Back leaves the region as a whole rather than stepping through its charts. */
export function useRegionChart<Id extends StackedRegionId>(id: Id) {
  const charts: readonly { key: RegionChartKey<Id>; label: string }[] = REGION_CHARTS[id];
  const key: `${Id}-chart` = `${id}-chart`;
  const [chosen] = useUrlState(key);
  const choose = (chart: DashboardUrlState[typeof key]) => {
    const patch: DashboardUrlPatch = {};
    patch[key] = chart;
    replaceDashboardUrl(patch);
  };
  return { charts, chosen, choose };
}

export function ResearchLinks() {
  return (
    <nav className={styles.shortcuts} aria-label="Explore Model Atlas">
      {RESEARCH_REGION_IDS.map((id) => (
        <RegionLink key={id} id={id} />
      ))}
    </nav>
  );
}

/** A plain click scrolls to the region without losing filters. The href opens the same chart in a new tab. */
function RegionLink({
  id,
  rail,
}: {
  id: ResearchRegionId;
  rail?: { current: boolean; onChange: () => void };
}) {
  const section = useRegionSection(id);
  const charts = isStackedRegion(id) ? REGION_CHARTS[id] : null;
  // Switching charts changes the region's height and moves the rail's journey star.
  const onChange = rail?.onChange;
  useLayoutEffect(() => onChange?.(), [section, onChange]);
  return (
    <a
      href={`/${section}`}
      aria-current={rail?.current ? "location" : undefined}
      title={charts?.map((chart) => chart.label).join(" · ")}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return;
        event.preventDefault();
        showDashboardSection(section);
        const target = regionElement(id);
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: "start" });
      }}
    >
      {isStackedRegion(id) ? (
        <ChartNames id={id} mark={rail && <ChartDots id={id} />} />
      ) : (
        researchRegionLabel(id)
      )}
      {rail == null && <ArrowDown aria-hidden="true" size={14} />}
    </a>
  );
}

/** Reserve the longest chart name's width so switching charts never moves the other destinations. A `mark` stands against the shown name. */
function ChartNames({ id, mark }: { id: StackedRegionId; mark?: ReactNode }) {
  const { charts, chosen } = useRegionChart(id);
  return (
    <span className="chart-names">
      {charts.map((chart) => (
        <span key={chart.key} data-shown={chart.key === chosen}>
          {chart.label}
          {chart.key === chosen && mark}
        </span>
      ))}
    </span>
  );
}

/** One dot per chart in the order of the names beside the region's title, the shown chart's lit, so the rail says that more charts wait there. */
function ChartDots({ id }: { id: StackedRegionId }) {
  const { charts, chosen } = useRegionChart(id);
  return (
    <span className={styles.charts} aria-hidden="true">
      {charts.map((chart) => (
        <i key={chart.key} data-shown={chart.key === chosen} />
      ))}
    </span>
  );
}

/** Each chart keeps its position in the index when the region remounts, including keyboard focus on the chosen view, and the chart it opens fades in under it. */
function ChartIndex({ id }: { id: StackedRegionId }) {
  const { charts, chosen, choose } = useRegionChart(id);
  const indexRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (pressedIndex !== id) return;
    pressedIndex = null;
    const index = indexRef.current!;
    index.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    const plane = index.closest("header")?.nextElementSibling;
    if (plane != null) fadeIn(plane);
  }, [id, chosen]);
  return (
    <div
      ref={indexRef}
      className="dashboard-section-index"
      role="group"
      aria-label={`${researchRegionLabel(id)} charts`}
      data-capture-exclude
    >
      {charts.map((chart) => (
        <button
          key={chart.key}
          type="button"
          aria-pressed={chart.key === chosen}
          onClick={() => {
            if (chart.key === chosen) return;
            pressedIndex = id;
            holdDashboardPosition();
            choose(chart.key);
          }}
        >
          {chart.label}
        </button>
      ))}
    </div>
  );
}

let pressedIndex: StackedRegionId | null = null;

let settling: number | undefined;

/**
 * Keep the scroll position through a chart switch or a change in the sticky rail's height.
 * Scroll anchoring would slide the heading behind an expanding rail or move it as chart rows arrive.
 * A chart can mount short before its plots measure themselves, so hold the page height until layout settles.
 */
export function holdDashboardPosition() {
  const page = document.documentElement;
  page.style.overflowAnchor = "none";
  document.body.style.minHeight = `${page.scrollHeight}px`;
  window.clearTimeout(settling);
  settling = window.setTimeout(() => {
    page.style.removeProperty("overflow-anchor");
    document.body.style.removeProperty("min-height");
  }, SWITCH_SETTLE_MS);
}

/**
 * A capture keeps only the current title, omitting the interactive chart names and actions.
 * A figure region's image is its own frame with its plots redrawn at the image's width, named by `capture.title`; a region that renders a separate image supplies its own `capture.action`.
 */
export function ResearchRegion({
  id,
  className,
  plane,
  capture,
  children,
}: {
  id: ResearchRegionId;
  className?: string;
  plane?: string;
  capture: { title: string; fileName: string } | { action: ReactNode };
  children: ReactNode;
}) {
  const regionRef = useRef<HTMLElement>(null);
  const [reading, setReading] = useState<HTMLElement | null>(null);
  const titleId = `${id}-title`;
  const section = useRegionSection(id);
  return (
    <section
      id={section}
      tabIndex={-1}
      data-region={id}
      ref={regionRef}
      className={
        className == null ? "dashboard-research-section" : `dashboard-research-section ${className}`
      }
      aria-labelledby={titleId}
    >
      <header className="dashboard-section-head">
        <h2 id={titleId} className="dashboard-section-title">
          {isStackedRegion(id) ? <ChartNames id={id} /> : researchRegionLabel(id)}
        </h2>
        {isStackedRegion(id) && <ChartIndex id={id} />}
        <div ref={setReading} className="dashboard-section-reading" />
        <div className="dashboard-section-actions" data-capture-exclude>
          {"action" in capture ? (
            capture.action
          ) : (
            <CaptureButton
              captureWidth={ARTIFACT_WIDTH}
              fileName={capture.fileName}
              targetRef={regionRef}
              title={capture.title}
              onStaged={redrawPlotsForCapture}
            />
          )}
          <CopyDashboardLink section={section} />
        </div>
      </header>
      <SectionReading value={reading}>
        <div className={plane}>{children}</div>
      </SectionReading>
    </section>
  );
}

/**
 * Align deep links once the regions are on the page and report the region entering the upper viewport band.
 *
 * The same scroll frame moves the rail's journey star between the region links and marks the rail once it is pinned, written as CSS variables and an attribute so scrolling never re-renders the rail.
 * The returned callback places the journey again after a change that moves the links or the regions without a scroll.
 */
function useCurrentResearchRegion(
  railRef: RefObject<HTMLElement | null>,
  indexRef: RefObject<HTMLElement | null>,
) {
  const [currentRegion, setCurrentRegion] = useState<ResearchRegionId | null>(null);
  const scheduleRef = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    let updateFrame: number | null = null;
    let anchored: ResearchRegionId | undefined;
    const updateCurrentRegion = () => {
      updateFrame = null;
      // Found on every frame: a stacked region's element is replaced when its chart changes.
      const regions = RESEARCH_REGION_IDS.flatMap((id) => {
        const element = regionElement(id);
        return element == null ? [] : [{ element, id, top: element.getBoundingClientRect().top }];
      });
      if (regions.length === 0) return;
      const activationLine = window.innerHeight * 0.45;
      const offsets = regions.map((region) => region.top - activationLine);
      let reached = -1;
      while (reached + 1 < offsets.length && offsets[reached + 1]! <= 0) reached += 1;
      const remaining = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
      if (remaining <= 1) reached = regions.length - 1;
      const current = regions[reached];
      // A resize should only realign a heading that was already at its scroll margin.
      anchored =
        current &&
        current.top >= 0 &&
        Math.abs(current.top - parseFloat(getComputedStyle(current.element).scrollMarginTop)) <= 1
          ? current.id
          : undefined;
      const rail = railRef.current;
      rail?.toggleAttribute("data-pinned", rail.getBoundingClientRect().top <= 0);
      setCurrentRegion(current?.id ?? null);
      placeJourney(indexRef.current, regions, offsets, reached, remaining);
    };
    const scheduleUpdate = () => {
      if (updateFrame == null) {
        updateFrame = window.requestAnimationFrame(updateCurrentRegion);
      }
    };
    let alignmentFrame: number | null = null;
    const alignRegion = (target?: ResearchRegionId) => {
      if (alignmentFrame != null) window.cancelAnimationFrame(alignmentFrame);
      // URL-backed controls hydrate before measuring the selected region's final position.
      alignmentFrame = window.requestAnimationFrame(() => {
        alignmentFrame = window.requestAnimationFrame(() => {
          alignmentFrame = null;
          const section = target ?? readDashboardUrl(new URL(window.location.href)).section;
          if (section != null)
            regionElement(sectionRegion(section))?.scrollIntoView({
              block: "start",
              behavior: target ? "instant" : "auto",
            });
          scheduleUpdate();
        });
      });
    };
    const followUrl = () => alignRegion();
    const resize = () => (anchored ? alignRegion(anchored) : scheduleUpdate());
    scheduleRef.current = scheduleUpdate;
    // A direct link must open on its region, without animating through the other views while they mount.
    const initial = readDashboardUrl(new URL(window.location.href)).section;
    if (initial != null) {
      const region = sectionRegion(initial);
      regionElement(region)?.scrollIntoView({ block: "start", behavior: "instant" });
      alignRegion(region);
    }
    window.addEventListener("popstate", followUrl);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    scheduleUpdate();
    return () => {
      scheduleRef.current = null;
      if (alignmentFrame != null) window.cancelAnimationFrame(alignmentFrame);
      window.removeEventListener("popstate", followUrl);
      if (updateFrame != null) {
        window.cancelAnimationFrame(updateFrame);
      }
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", scheduleUpdate);
    };
  }, [railRef, indexRef]);

  const placeAgain = useCallback(() => scheduleRef.current?.(), []);
  return [currentRegion, placeAgain] as const;
}

/**
 * Place the journey star on the rail: it approaches the first region from the track start, travels link to link as each region reaches the activation line, and reaches the track end at the page's actual scroll limit.
 * Links the star has passed are marked reached so their waypoints light.
 */
function placeJourney(
  nav: HTMLElement | null,
  regions: { element: HTMLElement }[],
  offsets: number[],
  reached: number,
  remaining: number,
) {
  const links = nav == null ? [] : Array.from(nav.querySelectorAll<HTMLAnchorElement>("a"));
  const first = links[0];
  const last = links.at(-1);
  if (nav == null || first == null || last == null || links.length !== regions.length) return;
  const centres = links.map((link) => link.offsetLeft + link.offsetWidth / 2);
  const start = first.offsetLeft + JOURNEY_INSET;
  const end = last.offsetLeft + last.offsetWidth - JOURNEY_INSET;
  const lastIndex = regions.length - 1;
  let position: number;
  if (reached === -1) {
    position = start + (centres[0]! - start) * clamp01(1 - offsets[0]! / window.innerHeight);
  } else if (reached < lastIndex) {
    const span = offsets[reached + 1]! - offsets[reached]!;
    position =
      centres[reached]! +
      (centres[reached + 1]! - centres[reached]!) * clamp01(-offsets[reached]! / span);
  } else {
    const travelled = Math.max(0, -offsets[lastIndex]!);
    const travel = remaining <= 1 ? 1 : clamp01(travelled / (travelled + remaining));
    position = centres[lastIndex]! + (end - centres[lastIndex]!) * travel;
  }
  nav.style.setProperty("--journey-start", `${start}px`);
  nav.style.setProperty("--journey-end", `${end}px`);
  nav.style.setProperty("--journey", `${position.toFixed(1)}px`);
  links.forEach((link, index) => {
    link.dataset.reached = String(index <= reached);
  });
}
