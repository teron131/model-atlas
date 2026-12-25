/** The Timeline chart's drawn scene, derived as plain values from the windowed models, the plot's size, the replay frame, and the reader's pick, pointer, and find query. */

import { scaleLinear, scaleUtc } from "d3-scale";

import { clamp, easeOut } from "../../../../src/model-atlas/math-utils";
import {
  horizonAcross,
  plotBoundsFor,
  polylineSegments,
  type RimPoint,
  SCATTER_CHART_MARGIN,
  scatterChartMargin,
} from "../../plot/geometry";
import {
  type CalloutLayout,
  crowdedOutLabels,
  labelBounds,
  labelBoxes,
  NAME_CLEARANCE,
  placeBesideStars,
  placeInSky,
  type PointLabelPlacement,
  type PointLabelSize,
  type SkyLayout,
} from "../../plot/label-placement";
import { FRONTIER_BODY_RADIUS, MUTED_STAR_GLOW, type SkyPlotScene } from "../../plot/sky-renderer";
import { providerChartColor } from "../../shared/provider-theme";
import type { LocatedModels } from "../ChartFind";
import {
  DAY_MS,
  isLandmark,
  type TimelinePoint,
  timelinePointLabel,
  timelineScoreDomain,
} from "./chart-data";
import { arrival, RECORD_RISE_MS, type ReplayFrame } from "./replay";

// Frontier names sit in the open sky above and before their stars, as Pareto's do: the rim only rises to the right, so it never runs there, and the field of other models below it stays clear; a name with no room there gives way.
const SKY_SIDE = [[-1, -1]] as const;

type TimelineScene = ReturnType<typeof timelineScene>;
type LabelSizes = Record<string, PointLabelSize>;
type LabelPlacements = Map<string, PointLabelPlacement>;

/**
 * Everything the chart draws except where its names go, which waits on their measured sizes: `frontierNamesKey`, `frontierNameCallouts`, `addedNames`, `addedNamesKey`, then `addedNameCallouts`, each callout step after the placements of the key before it.
 * `start` and `end` bound the window in epoch milliseconds, `range` is the window as shares of the population's span, and `reached` is the replay's reveal date or else `end`.
 */
export function timelineScene({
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
  located,
}: {
  width: number;
  compact: boolean;
  frame: ReplayFrame | null;
  /** The range preset last chosen; a window dragged from it keeps its name, so the stars follow the drag at once. */
  period: string;
  start: number;
  end: number;
  range: readonly [number, number];
  reached: number;
  windowed: readonly TimelinePoint[];
  visible: readonly TimelinePoint[];
  records: readonly TimelinePoint[];
  ties: readonly TimelinePoint[];
  byScore: readonly TimelinePoint[];
  picked: TimelinePoint | undefined;
  preview: TimelinePoint | null;
  /** The lab a Labs star points at, whose stars stay lit while the other labs dim. */
  rowLab: string | null;
  labRecords: readonly TimelinePoint[];
  /** The ids the find field's query matches, or `null` while it holds none. */
  matches: ReadonlySet<string> | null;
  located: LocatedModels;
}) {
  const prior = records.filter((point) => Date.parse(point.releaseDate) < start).at(-1);
  const frontier = records.filter((point) => {
    const date = Date.parse(point.releaseDate);
    return date >= start && date <= reached;
  });
  // The models on the frontier curve: its records and the models level with them, in release order.
  const curve = [
    ...frontier,
    ...ties.filter((point) => Date.parse(point.releaseDate) <= reached),
  ].sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
  const frontierIds = new Set(frontier.map((point) => point.id));
  // The picked model, else the frontier's newest record, or the newest model in a window that holds no record: the readout rests on it while no star is pointed at, and it is the chart's one tab stop.
  const chosen = picked ?? frontier.at(-1) ?? visible.at(-1);
  // No width goes below this height: the plot names every curve model, and a shorter one leaves their names no room above the rim.
  const height = clamp(width * 0.4, 520, 640);
  const margin = scatterChartMargin(SCATTER_CHART_MARGIN, compact);
  const padding = Math.max((end - start) * 0.025, 14 * DAY_MS * (range[1] - range[0]));
  // The window's scores and the record it opens under set the scale; a running replay frames its own stretch of the window and settles back onto this framing.
  const [low, high] = timelineScoreDomain(
    [...windowed, ...(prior ? [prior] : [])].map((point) => point.score),
  );
  const windowView = { start: start - padding, end: end + padding, low, high };
  const camera = frame?.view ?? windowView;
  const x = scaleUtc()
    .domain([new Date(camera.start), new Date(camera.end)])
    .range([margin.left, width - margin.right]);
  const y = scaleLinear()
    .domain([camera.low, camera.high])
    .range([height - margin.bottom, margin.top]);
  const xPoint = (point: TimelinePoint) => x(new Date(point.releaseDate));
  // A replay brings each model in a little larger and fainter than its mark, settling a moment after it is reached.
  const arrived = (point: TimelinePoint) => (frame == null ? 1 : arrival(frame.age(point.id)));
  // Stars share the Pareto plot's scale; this field is far denser, so they sit at the small end of it.
  const markRadius = (point: TimelinePoint) => (frontierIds.has(point.id) ? 2.8 : 2.4);
  const pointRadius = (point: TimelinePoint) =>
    (picked?.id === point.id ? 3.6 : markRadius(point)) * (1.4 - 0.4 * arrived(point));
  // The star under the pointer, else the picked one: as on Pareto, its guides drop from it and its name is lit.
  const active = preview ?? picked ?? null;
  // A Labs star keeps its lab lit while the other labs dim; otherwise the active star dims every other, as on Pareto, and while the field holds a query only the stars it matches stay lit. A replay fades each model in.
  const dimmed = (point: TimelinePoint) =>
    point.id !== active?.id &&
    (rowLab != null
      ? rowLab !== point.provider
      : active != null || (matches != null && !matches.has(point.id)));
  const matched = (point: TimelinePoint) => rowLab == null && matches?.has(point.id) === true;
  const pointOpacity = (point: TimelinePoint) =>
    (dimmed(point) ? MUTED_STAR_GLOW : 1) * arrived(point);
  const highlights = byScore.slice(0, 3);
  const landmark = visible.find(isLandmark);
  const plotBounds = plotBoundsFor(width, height, margin);
  // A replay draws only the stars its camera frames.
  const drawn =
    frame == null
      ? visible
      : visible.filter((point) => {
          const cx = xPoint(point);
          return cx >= plotBounds.left - 8 && cx <= plotBounds.right + 8;
        });
  // The settled chart names its frontier curve, as Pareto names its frontier, and always the located models in their pills' order, GPT-4, and its leaders, which take priority over the curve's newest models and then its oldest, so a crowded stretch, as on a phone, keeps those names first; a replay names the curve models its camera frames.
  const kept =
    frame != null
      ? []
      : distinct([
          ...[...located.keys()].flatMap((id) => drawn.filter((point) => point.id === id)),
          ...(landmark ? [landmark] : []),
          ...highlights,
        ]);
  const named =
    frame != null
      ? curve.filter((point) => drawn.includes(point))
      : distinct([...kept, ...[...curve].reverse()]);
  // Two stars never share a name: a phone's names drop their release months, so GPT-4's dated versions would all read "GPT-4", and the first listed keeps it.
  const labelled = named.filter(
    (point, index) =>
      named.findIndex(
        (other) => timelinePointLabel(other, compact) === timelinePointLabel(point, compact),
      ) === index,
  );
  // The active and picked models, which the settled chart always names, as `addedNames` sets out.
  const pointed =
    frame != null
      ? []
      : [active, picked].flatMap((point) => (point && drawn.includes(point) ? [point] : []));
  // The focused lab's records within reach, which its strokes join; only its newest is named, where its line ends, since naming every record crowds the field.
  const labStars = labRecords.filter((point) => {
    const date = Date.parse(point.releaseDate);
    return date >= start && date <= reached && drawn.includes(point);
  });
  const labStarIds = new Set(labStars.map((point) => point.id));
  const labNewest = labStars.at(-1);
  const labNamed =
    frame == null && labNewest != null && !labelled.includes(labNewest) ? [labNewest] : [];
  const yTicks = y.ticks(5);
  const ticks = x.ticks(compact ? 4 : 7).map(Number);
  // In a replay the newest record's level climbs from the one it beat, and the reached region ends at the reveal until the camera settles.
  const levels = [...(prior ? [prior] : []), ...frontier];
  const horizon = levels.map((point, index) => {
    const level = y(point.score);
    const below = y(levels[index - 1]?.score ?? point.score);
    const age = frame && index === levels.length - 1 ? frame.age(point.id) : null;
    return {
      x: point === prior ? x(new Date(start)) : xPoint(point),
      y: age == null ? level : below + (level - below) * easeOut(age / RECORD_RISE_MS),
    };
  });
  const reveal =
    frame == null
      ? plotBounds.right
      : x(new Date(frame.at)) + (plotBounds.right - x(new Date(frame.at))) * frame.settle;
  // Records hold until they are beaten, so the record standing at the window's start runs in level from the left; with none before it the edge falls away there.
  const settledRim = horizonAcross(horizon, plotBounds, prior == null ? "left" : null);
  const rim =
    frame == null ? settledRim : duskAfter(settledRim, reveal, plotBounds.bottom, frame.settle);
  // The focused lab's records, entering at the window's start as the frontier does and ending at its latest record within reach.
  const labPrior = labRecords.filter((point) => Date.parse(point.releaseDate) < start).at(-1);
  const labLine = [
    ...(labPrior ? [{ x: x(new Date(start)), y: y(labPrior.score) }] : []),
    ...labStars.map((point) => ({ x: xPoint(point), y: y(point.score) })),
  ];
  const labSegments = polylineSegments(labLine);
  // Names are placed as Pareto's are, clear of every star; a replay's camera moves every frame, too often to search placements, so its labels sit beside their stars until the chart settles.
  const settled = frame == null && labelled.length > 0;
  const obstacles = settled
    ? visible.map((point) => ({
        key: point.id,
        cx: xPoint(point),
        cy: y(point.score),
        radius: markRadius(point),
      }))
    : [];
  const leader = frontier.at(-1);
  const sky: SkyPlotScene = {
    width,
    height,
    bounds: plotBounds,
    altitude: true,
    view: period,
    stars: drawn.map((point) => ({
      key: point.id,
      x: xPoint(point),
      y: y(point.score),
      color: providerChartColor(point.provider),
      // The focused lab's records take the record stars' rays, so its line is read star by star, and so do the stars a find query matches, so they stand out of the dimmed field.
      role:
        point === leader
          ? "leader"
          : frontierIds.has(point.id) || labStarIds.has(point.id) || matched(point)
            ? "frontier"
            : "star",
      glow: pointOpacity(point),
      scale: 1.4 - 0.4 * arrived(point),
    })),
    // Only a star the reader hovers or picks flares, as on Pareto; the readout's default leader stays a plain leader star.
    flare: (preview ?? picked)?.id ?? null,
    found: [...located].map(([key, at]) => ({ key, at })),
    compact,
  };
  return {
    compact,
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
    kept,
    labelled,
    pointed,
    labNamed,
    yTicks,
    ticks,
    horizon,
    reveal,
    rim,
    muted: rowLab != null || matches != null,
    labPrior,
    labSegments,
    settled,
    obstacles,
    sky,
  };
}

function distinct(points: readonly TimelinePoint[]) {
  return [...new Map(points.map((point) => [point.id, point])).values()];
}

// How far past the revealed date a replay's edge takes to lose its light, and how far it sinks on the way.
const DUSK = { over: 150, sink: 80 };

/** A replay's edge past the date it has reached, where nothing is known yet: it loses its light and sinks toward the plot's foot, and rises level again as the replay settles. */
function duskAfter(
  rim: readonly RimPoint[],
  reveal: number,
  foot: number,
  settle: number,
): RimPoint[] {
  const known = rim.slice(0, -1);
  const last = known.at(-1);
  const end = rim.at(-1);
  if (last == null || end == null) return [...rim];
  const sunk = (y: number) => last.y + (y - last.y) * (1 - settle);
  return [
    ...known,
    { x: Math.max(reveal, last.x), y: last.y, level: 1 },
    { x: Math.max(reveal, last.x) + DUSK.over, y: sunk(last.y + DUSK.sink), level: settle },
    { x: end.x, y: sunk(foot), level: settle },
  ];
}

type FrontierNamesLayout = CalloutLayout & Pick<SkyLayout, "segments">;

/** The settled frontier names' placement problem as a string, so placements are searched again only when it changes; `null` while nothing is to be placed. */
export function frontierNamesKey(scene: TimelineScene, labelSizes: LabelSizes) {
  const { labelled, kept, settled, xPoint, y, markRadius, obstacles, plotBounds, rim } = scene;
  // The frontier's names also keep clear of its edge.
  return !settled
    ? null
    : JSON.stringify({
        labels: labelled.map((point, index) => ({
          key: point.id,
          label: timelinePointLabel(point, scene.compact),
          cx: xPoint(point),
          cy: y(point.score),
          radius: markRadius(point),
          size: labelSizes[timelinePointLabel(point, scene.compact)],
          // A phone places the names it always keeps first and lets the rest of the curve give way, keeping its field clear; wider plots rank every name, crowding out the lowest first.
          ...(scene.compact && index >= kept.length
            ? { mayGiveWay: true }
            : { priority: labelled.length - index }),
        })),
        obstacles,
        bounds: labelBounds(plotBounds),
        directions: SKY_SIDE,
        segments: polylineSegments(rim),
      } satisfies FrontierNamesLayout);
}

/** Placements for the frontier names that `frontierNamesKey` states: a phone names curve models in the sky above the edge, on a leader where a name cannot sit close, and where the sky near a star is full, drops a name it always keeps just under the rim and leaves out the rest; wider plots set names beside their stars. */
export function placeFrontierNames(layoutKey: string | null, compact: boolean) {
  if (layoutKey == null) return new Map<string, PointLabelPlacement>();
  if (!compact) return placeBesideStars(layoutKey, false);
  const { labels, bounds, segments }: FrontierNamesLayout = JSON.parse(layoutKey);
  return placeInSky({
    labels,
    bounds,
    segments,
    rises: "right",
    clearance: NAME_CLEARANCE.compact,
  });
}

/** The frontier names as placed, and which of them are crowded out: on a phone, those the settled placement left out. */
export function frontierNameCallouts(
  scene: TimelineScene,
  labelSizes: LabelSizes,
  labelPlacements: LabelPlacements,
) {
  const callouts = scene.labelled.map((point) => ({
    key: point.id,
    placement: labelPlacements.get(point.id),
    size: labelSizes[timelinePointLabel(point, scene.compact)],
  }));
  return {
    callouts,
    crowded: !scene.compact
      ? crowdedOutLabels(callouts, false)
      : new Set(
          scene.settled ? callouts.flatMap(({ key, placement }) => (placement ? [] : [key])) : [],
        ),
  };
}

type FrontierNames = ReturnType<typeof frontierNameCallouts>;

/** The names placed around the frontier names left standing, which keep their places as the pointer moves: the pointed models those leave unnamed, then the focused lab's newest record. */
export function addedNames(scene: TimelineScene, { crowded }: FrontierNames) {
  return distinct([
    ...scene.pointed.filter((point) => !scene.labelled.includes(point) || crowded.has(point.id)),
    ...scene.labNamed,
  ]);
}

/** The added names' placement problem around the frontier names left standing, as `frontierNamesKey` states the frontier's; `null` while there is no name to place. */
export function addedNamesKey(
  scene: TimelineScene,
  labelSizes: LabelSizes,
  added: readonly TimelinePoint[],
  { callouts, crowded }: FrontierNames,
) {
  const { settled, xPoint, y, markRadius, obstacles, plotBounds, labSegments } = scene;
  const standingBoxes = labelBoxes(
    callouts.filter(({ key }) => !crowded.has(key)),
    2,
  );
  return added.length === 0 || !settled
    ? null
    : JSON.stringify({
        labels: added.map((point) => ({
          key: point.id,
          hasGuides: point.id === scene.active?.id,
          label: timelinePointLabel(point, scene.compact),
          cx: xPoint(point),
          cy: y(point.score),
          radius: markRadius(point),
          size: labelSizes[timelinePointLabel(point, scene.compact)],
        })),
        obstacles,
        bounds: labelBounds(plotBounds),
        reservedBoxes: standingBoxes,
        segments: labSegments,
      } satisfies CalloutLayout);
}

/** The added names as placed, and which names, standing frontier ones included, are crowded out once they join: a pointed model's name stands whatever it covers, as Pareto's lit names do, while the lab's name gives way to the standing ones. */
export function addedNameCallouts(
  scene: TimelineScene,
  labelSizes: LabelSizes,
  added: readonly TimelinePoint[],
  addedPlacements: LabelPlacements,
  { callouts, crowded }: FrontierNames,
) {
  const addedCallouts = added.map((point) => ({
    key: point.id,
    placement: addedPlacements.get(point.id),
    size: labelSizes[timelinePointLabel(point, scene.compact)],
  }));
  const isPointed = ({ key }: { key: string }) => scene.pointed.some(({ id }) => id === key);
  const addedCrowded = crowdedOutLabels(
    [
      ...addedCallouts.filter(isPointed),
      ...callouts.filter(({ key }) => !crowded.has(key)),
      ...addedCallouts.filter((callout) => !isPointed(callout)),
    ],
    scene.compact,
  );
  return { addedCallouts, addedCrowded };
}

/** A stroke joining two of a lab's records, stopped short of each star, or `null` where the stars sit too close for one; a stroke entering at the window's edge starts there, where no star stands. */
export function constellationStroke(
  segment: { x1: number; y1: number; x2: number; y2: number },
  fromEdge: boolean,
) {
  const length = Math.hypot(segment.x2 - segment.x1, segment.y2 - segment.y1);
  const head = fromEdge ? 0 : FRONTIER_BODY_RADIUS;
  if (length <= head + FRONTIER_BODY_RADIUS * 2) return null;
  const ux = (segment.x2 - segment.x1) / length;
  const uy = (segment.y2 - segment.y1) / length;
  return {
    x1: segment.x1 + ux * head,
    y1: segment.y1 + uy * head,
    x2: segment.x2 - ux * FRONTIER_BODY_RADIUS,
    y2: segment.y2 - uy * FRONTIER_BODY_RADIUS,
  };
}
