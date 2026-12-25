"use client";

/** The Timeline panel owns the view's state and interactions (lab filter, find field, time window, pick and pointer, replay) and renders what `scene.ts` derives from them, with Labs and the evidence disclosure beneath; it loads only the published chart points, leaving full evidence to `TimelineEvidence`. */

import dynamic from "next/dynamic";
import {
  type CSSProperties,
  memo,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";

import { clamp01, easeOut } from "../../../../src/model-atlas/math-utils";
import type { ModelAtlasModel } from "../../../../src/model-atlas/stats/types";
import { positionCatalogId } from "../../../../src/model-atlas/timeline/schemas";
import { openModelSheet } from "../../model-sheet/open";
import { ResearchRegion } from "../../ResearchRegions";
import type { ModelSuggestionRow } from "../../shared/ModelSuggestions";
import { useFadeOnChange } from "../../shared/motion";
import { providerChartColor, providerDisplayName, providerLogo } from "../../shared/provider-theme";
import type { SearchDocument } from "../../shared/search";
import { useUrlState } from "../../use-url-state";
import { ChartFind, chartFindMatches, type ChartFindState, useChartFind } from "../ChartFind";
import { InstrumentReadout } from "../ChartReadout";
import { Horizon } from "../plot/Horizon";
import {
  CursorProjectionLayer,
  markHighlight,
  pickAt,
  pickNames,
  pointerPosition,
} from "../plot/Interaction";
import { placeBesideStars } from "../plot/label-placement";
import {
  CHART_WIDTH,
  LabelMasks,
  starCore,
  StarGlows,
  TextPointLabel,
  useLabelSizes,
  XAxisTicks,
  YAxisTicks,
  YAxisTitle,
} from "../plot/Primitives";
import { SkyPlot } from "../plot/SkyPlot";
import { useChartLayout } from "../use-chart-layout";
import {
  DATE_FORMAT,
  DAY_MS,
  MONTH_FORMAT,
  TIMELINE_CHART_PATH,
  type TimelinePoint,
  timelinePointLabel,
} from "./chart-data";
import { coverageFrontier, frontierTies, RECORD_MINIMUM_SUPPORT } from "./frontier";
import { TimelineLabs } from "./Labs";
import { OrganizationSelect } from "./OrganizationSelect";
import { followReplayPlan, useReplay } from "./replay";
import {
  addedNameCallouts,
  addedNames,
  addedNamesKey,
  constellationStroke,
  frontierNameCallouts,
  frontierNamesKey,
  placeFrontierNames,
  timelineScene,
} from "./scene";
import { TimelineNavigator } from "./TimelineNavigator";
import { useTimelineData } from "./use-timeline-data";

import styles from "../graphs.module.css";
import timeline from "./timeline.module.css";

const TIMELINE_CAPTION = `A model sets a record only with at least ${Math.round(RECORD_MINIMUM_SUPPORT * 100)}% evidence support. This historical view uses its own filters.`;

// While a lab is pointed at, the other labs' names keep this share of their light, enough to stay legible as context.
const DIMMED_NAME_OPACITY = 0.35;

const TimelineEvidence = dynamic(
  () => import("./TimelineEvidence").then((module) => module.TimelineEvidence),
  { loading: () => <p role="status">Loading evidence…</p> },
);

/** Keep the historical population independent from present-day price, rank and recency filters; `currentModels` only links a selected model to its sheet when today's snapshot has it. */
export const TimelinePanel = memo(function TimelinePanel({
  currentModels,
}: {
  currentModels: readonly ModelAtlasModel[];
}) {
  const [period, setPeriod] = useUrlState("timeline-period");
  const [providers, setProviders] = useUrlState("timeline-provider");
  const [preview, setPreview] = useState<TimelinePoint | null>(null);
  // The lab a Labs star points at, the one hover that lights a lab; a star the pointer passes over only flares and fills the readout.
  const [rowLab, setRowLab] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const pointLabRow = useCallback((model: TimelinePoint | null) => {
    setPreview(model);
    setRowLab(model?.provider ?? null);
  }, []);
  // A keyboard-focused star picks its model.
  const focusStar = useCallback((point: TimelinePoint) => {
    setSelected(point.id);
    setPreview(point);
  }, []);
  // A pick holds while clicks stay on the Timeline or in a model sheet and lets go at a click anywhere else; on the chart itself, pressing open sky lets it go.
  useEffect(() => {
    if (selected == null) return;
    const release = (event: MouseEvent) => {
      if (
        !(
          event.target instanceof Element &&
          event.target.closest("[data-keeps-pick], [role=dialog]")
        )
      )
        setSelected(null);
    };
    document.addEventListener("click", release);
    return () => document.removeEventListener("click", release);
  }, [selected]);
  const [evidenceRequested, setEvidenceRequested] = useState(false);
  const [windowState, setWindowState] = useState<{ scope: string; range: [number, number] }>({
    scope: "",
    range: [0, 1],
  });
  // A running replay reveals models released up to the date it has reached and frames them with its own camera.
  const replay = useReplay();
  const frame = replay.frame;
  const stopReplay = replay.stop;
  const chooseProviders = useCallback(
    (keys: string[] | null) => {
      stopReplay();
      setProviders(keys);
    },
    [stopReplay, setProviders],
  );
  const scope = `${period}:${providers?.join(",") ?? "all"}`;
  const { plotHost, width, compact } = useChartLayout(CHART_WIDTH);
  // The page preloads the small chart payload; evidence stays on demand.
  const {
    data: points,
    error,
    retry,
  } = useTimelineData<TimelinePoint[]>(TIMELINE_CHART_PATH, "Unable to load Timeline.");

  const population = useMemo(
    () => points?.filter((point) => providers == null || providers.includes(point.provider)) ?? [],
    [points, providers],
  );
  const times = useMemo(
    () => population.map((point) => Date.parse(point.releaseDate)),
    [population],
  );
  const fullStart = times.length ? Math.min(...times) : 0;
  const fullEnd = times.length ? Math.max(fullStart + DAY_MS, ...times) : DAY_MS;
  const bounds: [number, number] = [fullStart, fullEnd];
  const yearStart = Math.max(0, 1 - (365 * DAY_MS) / (fullEnd - fullStart));
  const range: [number, number] =
    windowState.scope === scope ? windowState.range : [period === "year" ? yearStart : 0, 1];
  const preset =
    range[0] === 0 && range[1] === 1
      ? "all"
      : Math.abs(range[0] - yearStart) < 0.000001 && range[1] === 1
        ? "year"
        : "";

  const start = fullStart + range[0] * (fullEnd - fullStart);
  const end = fullStart + range[1] * (fullEnd - fullStart);
  const windowed = useMemo(
    () =>
      population.filter((point) => {
        const date = Date.parse(point.releaseDate);
        return date >= start && date <= end;
      }),
    [population, start, end],
  );
  const cutoff = frame?.at ?? null;
  const visible = useMemo(
    () =>
      cutoff == null
        ? windowed
        : windowed.filter((point) => Date.parse(point.releaseDate) <= cutoff),
    [windowed, cutoff],
  );
  // Records are set against every model in the population, so a window that starts after a record still measures its models against it.
  const records = useMemo(() => coverageFrontier(population), [population]);
  const reached = cutoff ?? end;
  const ties = useMemo(() => frontierTies(windowed, records), [windowed, records]);
  const byScore = useMemo(() => [...visible].sort((a, b) => b.score - a.score), [visible]);
  const evidenceModelIds = useMemo(() => byScore.map((point) => point.id), [byScore]);
  const currentModelLookup = useMemo(() => {
    const byId = new Map<string, ModelAtlasModel>();
    const byName = new Map<string, ModelAtlasModel>();
    for (const model of currentModels) {
      if (model.id != null) byId.set(model.id, model);
      if (model.name != null) byName.set(model.name, model);
    }
    return { byId, byName };
  }, [currentModels]);
  // A lab's leading model can lie outside the window, so a pick is found in the whole population.
  const picked = population.find((point) => point.id === selected);
  const pickLabRow = useCallback(
    (model: TimelinePoint | null) =>
      setSelected(model == null || picked?.id === model.id ? null : model.id),
    [picked?.id],
  );
  // The field searches every lab and date.
  const findDocuments = useMemo(() => (points ?? []).map(timelineSearchDocument), [points]);
  const [find, setFind] = useChartFind(
    "timeline-find",
    findDocuments,
    timelineSuggestionRow,
    timelinePointModelId,
  );
  const matches = useMemo(
    () => chartFindMatches(find, findDocuments, timelineSuggestionRow, (point) => point.id),
    [find, findDocuments],
  );
  // Only the lab a Labs star points at, or else the picked model's, draws its records, so its line is read against the field's frontier one lab at a time.
  const focusLab = rowLab ?? picked?.provider;
  const labRecords = useMemo(
    () =>
      focusLab == null
        ? []
        : coverageFrontier(population.filter((point) => point.provider === focusLab)),
    [population, focusLab],
  );
  const scene = timelineScene({
    width,
    compact,
    frame,
    period,
    start,
    end,
    range,
    reached,
    windowed,
    visible,
    records,
    ties,
    byScore,
    picked,
    preview,
    rowLab,
    labRecords,
    matches,
    located: find.located,
  });
  const {
    prior,
    frontier,
    frontierIds,
    chosen,
    active,
    height,
    margin,
    windowView,
    x,
    y,
    xPoint,
    arrived,
    markRadius,
    pointRadius,
    dimmed,
    pointOpacity,
    plotBounds,
    drawn,
    labelled,
    pointed,
    labNamed,
    yTicks,
    ticks,
    horizon,
    reveal,
    rim,
    muted,
    labPrior,
    labSegments,
    sky,
  } = scene;
  // The readout names the star under the pointer, or else the picked model, or else the frontier's newest record.
  const shown = preview ?? chosen;
  // Pareto's pointer guides drop from the active star, never from the readout's resting record, and only while that star is on the plot.
  const projection =
    active == null || !visible.includes(active)
      ? null
      : {
          x: xPoint(active),
          y: y(active.score),
          xValue: Date.parse(active.releaseDate),
          yValue: active.score,
        };
  const shownModel =
    shown == null
      ? undefined
      : (currentModelLookup.byId.get(positionCatalogId(shown.id) ?? "") ??
        currentModelLookup.byName.get(shown.name));
  // A record's step reads its gain over the record it beat, as a Pareto frontier step reads its trade from the model before it.
  const beaten = shown == null ? undefined : records[records.indexOf(shown) - 1];
  useEffect(() => {
    setPreview(null);
  }, [start, end]);
  // Located models outside the window or among hidden labs bring their labs and the whole span back, so their stars are on the chart when they flare; a single located model is also picked, so the readout shows it.
  const changeFind = (next: ChartFindState, located: readonly TimelinePoint[]) => {
    if (selected != null && find.located.has(selected) && !next.located.has(selected))
      setSelected(null);
    setFind(next);
    if (!located.length) return;
    stopReplay();
    const hiddenLabs =
      providers == null
        ? []
        : [...new Set(located.map((point) => point.provider))].filter(
            (provider) => !providers.includes(provider),
          );
    if (providers != null && hiddenLabs.length) setProviders([...providers, ...hiddenLabs]);
    const outside = located.some((point) => {
      const date = Date.parse(point.releaseDate);
      return date < start || date > end;
    });
    if (hiddenLabs.length || outside) {
      setWindowState({ scope: "", range: [0, 1] });
      setPeriod("all");
    }
    if (located.length === 1) setSelected(located[0]!.id);
  };
  const { svgRef, labelSizes } = useLabelSizes(
    [...labelled, ...pointed, ...labNamed]
      .map((point) => timelinePointLabel(point, compact))
      .join("\0"),
    compact,
  );
  const layoutKey = frontierNamesKey(scene, labelSizes);
  const labelPlacements = useMemo(
    () => placeFrontierNames(layoutKey, compact),
    [layoutKey, compact],
  );
  const frontierNames = frontierNameCallouts(scene, labelSizes, labelPlacements);
  const { callouts, crowded } = frontierNames;
  const added = addedNames(scene, frontierNames);
  const addedKey = addedNamesKey(scene, labelSizes, added, frontierNames);
  const addedPlacements = useMemo(() => placeBesideStars(addedKey, compact), [addedKey, compact]);
  const { addedCallouts, addedCrowded } = addedNameCallouts(
    scene,
    labelSizes,
    added,
    addedPlacements,
    frontierNames,
  );
  const hidden = (key: string) => crowded.has(key) || addedCrowded.has(key);
  const shownCallouts = [
    ...callouts.filter(({ key }) => !hidden(key)),
    ...addedCallouts.filter(({ key }) => !addedCrowded.has(key)),
  ];
  // The pointer picks as Pareto's does: a shown name picks its own star, elsewhere the nearest star within reach, and open sky nothing.
  const starAt = (event: ReactPointerEvent<SVGSVGElement>) => {
    const key = pickAt(
      pointerPosition(event),
      plotBounds,
      visible.map((point) => ({ key: point.id, x: xPoint(point), y: y(point.score) })),
      pickNames(shownCallouts),
    );
    return visible.find((point) => point.id === key) ?? null;
  };
  // Stars sit at their release day and score, and the camera places them through these four variables, so a frame that only moves the camera re-renders no star.
  const cameraStyle = {
    "--tx": `${x(new Date(fullStart))}px`,
    "--kx": `${x(new Date(fullStart + DAY_MS)) - x(new Date(fullStart))}px`,
    "--ty": `${y(0)}px`,
    "--ky": `${y(1) - y(0)}px`,
  } as CSSProperties;
  const guideMask = useId();
  // The axes take their new range where they stand, while the stars and their names travel.
  const axesRef = useFadeOnChange<SVGGElement>(period);
  const leaderMask = useId();
  // Hidden labels stay mounted for measurement. Only frontier labels animate during a replay.
  const renderName = (point: TimelinePoint, group: "frontier" | "added") => {
    const extra = group === "added";
    const cx = xPoint(point);
    const concealed = !extra && hidden(point.id);
    const age = extra ? null : frame?.age(point.id);
    const style = markHighlight(!concealed && point.id === active?.id, point.provider);
    let opacity = dimmed(point) ? DIMMED_NAME_OPACITY : 1;
    if (concealed || addedCrowded.has(point.id)) opacity = 0;
    else if (frame && age != null) {
      // Fade in on arrival, out at the camera's left edge and as the replay settles.
      opacity =
        easeOut((age - 120) / 300) * clamp01((cx - plotBounds.left) / 24) * (1 - frame.settle);
    }
    return (
      <g
        key={extra ? `added-${point.id}` : point.id}
        data-star-name={point.id}
        aria-hidden={concealed || undefined}
        className={style == null ? undefined : styles.litName}
        style={style}
        opacity={opacity}
      >
        <TextPointLabel
          label={timelinePointLabel(point, compact)}
          cx={cx}
          cy={y(point.score)}
          width={width}
          height={height}
          margin={margin}
          xOffset={concealed ? undefined : markRadius(point) + 8}
          placement={
            concealed ? undefined : (extra ? addedPlacements : labelPlacements).get(point.id)
          }
          leaderMask={concealed ? undefined : leaderMask}
        />
      </g>
    );
  };
  const cameraClip = useId();
  // Ticks are labelled at the resolution they are spaced at, so no two read the same.
  const tickSpacing = (ticks[1] ?? Infinity) - (ticks[0] ?? 0);
  const dateFormat = new Intl.DateTimeFormat(
    "en",
    tickSpacing < 28 * DAY_MS
      ? { timeZone: "UTC", month: "short", day: "numeric" }
      : tickSpacing < 360 * DAY_MS
        ? { timeZone: "UTC", month: "short", year: "numeric" }
        : { timeZone: "UTC", year: "numeric" },
  );

  const navigator =
    population.length > 0 ? (
      <TimelineNavigator
        points={population}
        bounds={bounds}
        // The window travels with a replay's camera.
        range={
          frame == null
            ? range
            : [
                Math.max(range[0], (frame.view.start - fullStart) / (fullEnd - fullStart)),
                Math.min(range[1], (frame.view.end - fullStart) / (fullEnd - fullStart)),
              ]
        }
        onChange={(range) => {
          replay.stop();
          setWindowState({ scope, range });
        }}
        preset={preset}
        onPreset={(value) => {
          replay.stop();
          setWindowState({ scope: "", range: [0, 1] });
          setPeriod(value);
        }}
        replay={{
          at: frame == null ? null : (frame.at - fullStart) / (fullEnd - fullStart),
          paused: replay.paused,
          onPlay: () =>
            replay.paused
              ? replay.resume()
              : replay.start(followReplayPlan(windowed, frontier, prior, start, end, windowView)),
          onPause: replay.pause,
          onStop: replay.stop,
        }}
      />
    ) : null;

  // The Timeline has its own request. Until it settles, there is no chart to capture or population to count.
  if (points == null) {
    return (
      <ResearchRegion
        id="timeline"
        className={styles.section}
        plane={styles.panel}
        capture={{ action: null }}
      >
        <div className={timeline.loading} role="status" aria-busy={!error}>
          {error || "Loading Timeline…"}
          {error && <button onClick={retry}>Retry</button>}
        </div>
      </ResearchRegion>
    );
  }

  return (
    <ResearchRegion
      id="timeline"
      className={styles.section}
      plane={styles.panel}
      capture={{ title: "Intelligence over time", fileName: "model-atlas-timeline" }}
    >
      <div className={timeline.content} data-keeps-pick>
        {/* The organization choice and the find field share the figure's top edge, as Pareto's performance choice and its field do; the readout runs beneath them. */}
        <div className={timeline.top}>
          <OrganizationSelect points={points} selected={providers} onChange={chooseProviders} />
          <ChartFind
            label="Locate models on the Timeline"
            find={find}
            documents={findDocuments}
            describe={timelineSuggestionRow}
            onChange={changeFind}
            nothingFound={() => "No Timeline model matches."}
          />
        </div>
        {shown != null ? (
          <InstrumentReadout
            className={timeline.readout}
            label="Timeline model details"
            name={shown.name}
            logo={providerLogo(shown.provider)}
            detail={[
              providerDisplayName(shown.provider),
              shown.coverage == null
                ? "support unknown"
                : `${Math.round(shown.coverage * 100)}% support`,
              ...(shown.indexOnly ? ["index only"] : []),
            ]}
            figures={[
              {
                value: shown.score.toFixed(1),
                label: { full: "Intelligence Index", short: "index" },
              },
              {
                value: DATE_FORMAT.format(Date.parse(shown.releaseDate)),
                label: { full: "released", short: "" },
              },
              ...(beaten == null
                ? []
                : [
                    {
                      value: `+${(shown.score - beaten.score).toFixed(1)}`,
                      label: daysAfter(beaten, shown),
                      step: true as const,
                    },
                  ]),
            ]}
            open={
              shownModel == null
                ? undefined
                : () => openModelSheet({ ...shownModel, reasoning_effort: null })
            }
          />
        ) : null}
        {!visible.length ? (
          <div className={timeline.loading} role="status">
            No dated models in this selection.
          </div>
        ) : (
          <>
            <div {...plotHost} className={`${styles.chartWrap} ${timeline.chart}`}>
              <SkyPlot
                scene={sky}
                horizon={
                  <Horizon
                    across="window"
                    rim={rim}
                    leader={horizon.at(-1) ?? null}
                    muted={muted}
                    moving={frame != null}
                    width={width}
                    bounds={plotBounds}
                    view={period}
                  />
                }
              >
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${width} ${height}`}
                  role="group"
                  aria-label="Timeline: Intelligence Index by release date"
                  onPointerMove={(event) => {
                    if (event.pointerType === "touch") return;
                    const point = starAt(event);
                    if (point?.id === preview?.id) return;
                    setPreview(point);
                  }}
                  onPointerLeave={() => setPreview(null)}
                  // Pressing a star or its name, or within reach of a star, picks it; pressing open sky lets the pick go.
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    const point = starAt(event);
                    if (event.pointerType === "touch") setPreview(point);
                    setSelected(point?.id ?? null);
                  }}
                  onBlur={() => setPreview(null)}
                >
                  <defs>
                    <LabelMasks
                      guideId={guideMask}
                      leaderId={leaderMask}
                      width={width}
                      height={height}
                      labels={shownCallouts}
                    />
                  </defs>
                  <g ref={axesRef}>
                    <XAxisTicks
                      ticks={ticks}
                      xPoint={(value) => x(new Date(value))}
                      y={height - margin.bottom}
                      format={(value) => dateFormat.format(value)}
                      keyPrefix="timeline"
                      labelMinGap={65}
                      readings={
                        projection == null
                          ? []
                          : [
                              {
                                x: projection.x,
                                text: DATE_FORMAT.format(projection.xValue),
                                anchor: "middle",
                              },
                            ]
                      }
                    />
                    <YAxisTicks
                      ticks={yTicks}
                      yPoint={y}
                      x={margin.left}
                      format={String}
                      keyPrefix="timeline"
                      reading={projection?.y}
                    />
                    <YAxisTitle
                      height={height}
                      margin={margin}
                      title="Intelligence Index"
                      compact={compact}
                    />
                  </g>
                  {frame == null ? null : (
                    <>
                      <defs>
                        {/* The camera frames part of the window, so what lies beyond it is cut at the plot's sides. */}
                        <clipPath id={cameraClip}>
                          <rect
                            x={plotBounds.left}
                            y={0}
                            width={plotBounds.right - plotBounds.left}
                            height={height}
                          />
                        </clipPath>
                      </defs>
                      <text
                        className={timeline.replayDate}
                        x={margin.left + 18}
                        y={margin.top + 14}
                        opacity={1 - frame.settle}
                      >
                        {MONTH_FORMAT.format(frame.at)}
                      </text>
                    </>
                  )}
                  <g clipPath={frame == null ? undefined : `url(#${cameraClip})`}>
                    {frame == null || !horizon.length ? null : (
                      <circle
                        className={timeline.replayTip}
                        cx={reveal}
                        cy={horizon.at(-1)!.y}
                        r={1.8}
                        opacity={1 - frame.settle}
                      />
                    )}
                    {focusLab == null ? null : (
                      // The focused lab's records are joined as a constellation, its strokes stopping short of each star and cut around the names.
                      <g
                        className={timeline.labLine}
                        mask={`url(#${guideMask})`}
                        style={{ "--lab": providerChartColor(focusLab) } as CSSProperties}
                        aria-hidden="true"
                      >
                        {labSegments.flatMap((segment, index) => {
                          const stroke = constellationStroke(
                            segment,
                            index === 0 && labPrior != null,
                          );
                          return stroke == null ? [] : [<line key={index} {...stroke} />];
                        })}
                      </g>
                    )}
                    <StarGlows
                      bounds={plotBounds}
                      stars={drawn.flatMap((point) =>
                        picked?.id === point.id || frontierIds.has(point.id)
                          ? [
                              {
                                key: point.id,
                                cx: xPoint(point),
                                cy: y(point.score),
                                radius: pointRadius(point),
                                color: providerChartColor(point.provider),
                                emphasis: picked?.id === point.id ? "selected" : "frontier",
                                opacity: dimmed(point) ? 0 : arrived(point),
                              },
                            ]
                          : [],
                      )}
                    />
                    <g
                      style={cameraStyle}
                      onKeyDown={(event) => {
                        const id =
                          event.target instanceof Element
                            ? event.target.getAttribute("data-star")
                            : null;
                        const point = drawn.find((star) => star.id === id);
                        if (!point) return;
                        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                          event.preventDefault();
                          const index = visible.indexOf(point);
                          const next =
                            visible[
                              Math.max(
                                0,
                                Math.min(
                                  visible.length - 1,
                                  index + (event.key === "ArrowRight" ? 1 : -1),
                                ),
                              )
                            ];
                          if (next) {
                            setSelected(next.id);
                            event.currentTarget
                              .querySelectorAll<SVGCircleElement>("circle[role=button]")
                              [drawn.indexOf(next)]?.focus();
                          }
                        }
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelected(point.id);
                        }
                      }}
                    >
                      {drawn.map((point) => (
                        <TimelineStar
                          key={point.id}
                          point={point}
                          day={(Date.parse(point.releaseDate) - fullStart) / DAY_MS}
                          radius={pointRadius(point)}
                          opacity={pointOpacity(point)}
                          color={providerChartColor(point.provider)}
                          chosen={chosen?.id === point.id}
                          picked={picked?.id === point.id}
                          onSelect={setSelected}
                          onFocus={focusStar}
                        />
                      ))}
                    </g>
                  </g>
                  <CursorProjectionLayer
                    projection={projection}
                    bounds={plotBounds}
                    xLabel={projection == null ? "" : DATE_FORMAT.format(projection.xValue)}
                    yLabel={projection == null ? "" : projection.yValue.toFixed(1)}
                    color={active == null ? undefined : providerChartColor(active.provider)}
                  />
                  <g className={styles.skyNames} aria-label="Frontier model labels">
                    {labelled.map((point) => renderName(point, "frontier"))}
                    {added.map((point) => renderName(point, "added"))}
                  </g>
                </svg>
              </SkyPlot>
            </div>
            {navigator}
            <TimelineLabs
              points={population}
              end={end}
              focusLab={focusLab ?? null}
              pickedId={picked?.id ?? null}
              onPoint={pointLabRow}
              onPick={pickLabRow}
            />
          </>
        )}
        {!visible.length && navigator}
      </div>
      {/* The caption and evidence read on the page; an exported image is the figure alone. */}
      <div className={styles.figureCaption} data-capture-exclude>
        <p>{TIMELINE_CAPTION}</p>
      </div>
      <details
        className={styles.commonEvidence}
        aria-label="Timeline evidence"
        data-capture-exclude
        data-keeps-pick
        onToggle={(event) => {
          if (event.currentTarget.open) setEvidenceRequested(true);
        }}
      >
        <summary className={styles.chartFooterCaption}>
          <span>Evidence & validation</span>
          <span>{visible.length} models</span>
          <span>Details</span>
        </summary>
        {evidenceRequested && (
          <TimelineEvidence
            modelIds={evidenceModelIds}
            selectedId={selected}
            onSelect={setSelected}
          />
        )}
      </details>
    </ResearchRegion>
  );
});

function timelineSearchDocument(point: TimelinePoint): SearchDocument<TimelinePoint> {
  return {
    value: point,
    primary: [point.name, point.provider, providerDisplayName(point.provider)],
  };
}

// A point's published model id; an archived model has none, so a pill naming it stays as typed.
function timelinePointModelId(point: TimelinePoint): string | null {
  return positionCatalogId(point.id);
}

/** A Timeline suggestion carries the Timeline's own Intelligence Index, the scale its y-axis reads. */
function timelineSuggestionRow(point: TimelinePoint): ModelSuggestionRow {
  return {
    key: point.id,
    name: point.name,
    provider: point.provider,
    logo: providerLogo(point.provider),
    intelligence: point.score,
  };
}

/** A star placed by its release day and score through the camera variables its group sets, so it re-renders only when its own mark changes. */
const TimelineStar = memo(function TimelineStar({
  point,
  day,
  radius,
  opacity,
  color,
  chosen,
  picked,
  onSelect,
  onFocus,
}: {
  point: TimelinePoint;
  /** Days since the population's first release. */
  day: number;
  radius: number;
  opacity: number;
  color: string;
  /** The picked model, or the frontier's newest record when none is picked, which is the chart's one tab stop. */
  chosen: boolean;
  picked: boolean;
  onSelect: (id: string) => void;
  onFocus: (point: TimelinePoint) => void;
}) {
  const core = starCore(radius, color);
  // An inline position travels with the markup into image exports, which inline only a fixed set of computed styles.
  const transform = `translate(calc(var(--tx) + ${day} * var(--kx)), calc(var(--ty) + ${point.score} * var(--ky)))`;
  return (
    <circle
      data-star={point.id}
      {...core}
      style={{ ...core.style, transform }}
      opacity={opacity}
      className={`${timeline.point} ${styles.starCore}`}
      role="button"
      tabIndex={chosen ? 0 : -1}
      aria-pressed={picked}
      aria-label={`${point.name}, ${point.releaseDate}, Intelligence Index ${point.score.toFixed(1)}`}
      onClick={() => onSelect(point.id)}
      onFocus={() => onFocus(point)}
    />
  );
});

/** The record a record beat and how many whole days later it arrived, naming that record where there is room. */
function daysAfter(beaten: TimelinePoint, record: TimelinePoint) {
  const days = Math.round(
    (Date.parse(record.releaseDate) - Date.parse(beaten.releaseDate)) / DAY_MS,
  );
  if (days === 0) return { full: `over ${beaten.name} the same day`, short: "the same day" };
  const span = `${days} ${days === 1 ? "day" : "days"}`;
  return { full: `over ${beaten.name}, ${span} later`, short: `in ${span}` };
}
