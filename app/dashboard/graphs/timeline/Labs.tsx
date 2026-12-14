"use client";

/** Each lab's best supported model sets its rank at the end of the Timeline window. Pointing at any of its stars previews that model and the lab's record history on the Timeline. */

import { scaleLinear } from "d3-scale";
import { memo, useId, useMemo, useState } from "react";

import { providerChartColor, providerDisplayName } from "../../shared/provider-theme";
import { starGuide, XAxisGuides } from "../plot/Interaction";
import { CHART_WIDTH, RankCurve, RankTrailGradient, XAxisTicks } from "../plot/Primitives";
import { QUIET } from "../plot/RowChart";
import { MUTED_STAR_GLOW } from "../plot/sky-renderer";
import { SkyFigure, StarMarks } from "../plot/SkyFigure";
import { useChartLayout } from "../use-chart-layout";
import type { TimelinePoint } from "./chart-data";
import { hasRecordSupport, LAB_MINIMUM_MODELS, LEADING_LAB_COUNT, leadingLabs } from "./frontier";
import { ROW_STAR, TimelineRow, timelineRows } from "./Rows";

import timeline from "./timeline.module.css";

// Each lab's row shows its strongest few models, enough to read the depth behind its leader without reaching back through its history.
const MODELS_PER_LAB = 5;

type LabRow = { leader: TimelinePoint; models: TimelinePoint[] };

/** `points` are the Timeline's population, its organization filter applied, and `end` its window's end in epoch ms; `focusLab` is the lab the chart draws, whose row stays lit while the others quiet; `pickedId` is the Timeline's picked model, which a row holds pointed while it lists it. */
export const TimelineLabs = memo(function TimelineLabs({
  points,
  end,
  focusLab,
  pickedId,
  onPoint,
  onPick,
}: {
  points: TimelinePoint[];
  end: number;
  focusLab: string | null;
  pickedId: string | null;
  onPoint: (model: TimelinePoint | null) => void;
  /** A click or tap on a star or its row's text picks its model; one in empty sky gives `null`. */
  onPick: (model: TimelinePoint | null) => void;
}) {
  const layout = useChartLayout(CHART_WIDTH);
  const trailId = useId();
  const [hovered, setHovered] = useState<string | null>(null);
  const [focusedRow, setFocusedRow] = useState<number | null>(null);
  const labRows = useMemo(() => rankLabs(points, end), [points, end]);
  if (labRows.length === 0) return null;

  const grid = timelineRows(layout.width, labRows.length, "labs");
  const { bounds, height, markY, labelBox } = grid;
  // Every row reads one index scale, spanning the listed labs' models, so the rows compare as the chart's y-axis does.
  const scores = labRows.flatMap(({ models }) => models.map((model) => model.score));
  const x = scaleLinear()
    .domain([Math.min(...scores), Math.max(...scores)])
    .nice()
    .range(grid.range);
  const ticks = x.ticks(bounds.right - bounds.left < 220 ? 3 : 5);
  const quiet = (provider: string) => focusLab != null && focusLab !== provider;
  const byId = new Map(
    labRows.flatMap(({ models }, row) =>
      models.map((model) => [model.id, { model, row }] as const),
    ),
  );
  // The star under the pointer, else the leader of a row the keyboard focuses, else the Timeline's pick while a row lists it, so a tap on a phone holds its guide.
  const focusedLeader = focusedRow == null ? undefined : labRows[focusedRow]?.leader;
  const pointedId = hovered ?? focusedLeader?.id ?? pickedId;
  const pointed = pointedId == null ? undefined : byId.get(pointedId);
  // The pointed model's index, read on the axis under its star.
  const guide =
    pointed == null
      ? null
      : starGuide(x(pointed.model.score), markY(pointed.row), pointed.model.score.toFixed(1));
  const point = (model: TimelinePoint | null) => {
    setHovered(model?.id ?? null);
    onPoint(model);
  };
  const stars = labRows.flatMap(({ leader, models }, index) =>
    models.map((model) => {
      const cx = x(model.score);
      const prominent = model === leader || model === pointed?.model;
      const crowded =
        !prominent &&
        models.some(
          (other) => other !== model && Math.abs(x(other.score) - cx) < 2 * ROW_STAR.star.radius,
        );
      return {
        key: model.id,
        x: cx,
        y: markY(index),
        color: providerChartColor(model.provider),
        ...(model === leader ? ROW_STAR.frontier : crowded ? ROW_STAR.crowded : ROW_STAR.star),
        glow: quiet(model.provider) ? MUTED_STAR_GLOW : prominent ? 1 : 0.78,
      };
    }),
  );
  const leaders = labRows.map(({ leader }, row) => ({ x: x(leader.score), y: markY(row) }));
  const labels = leaders.map((star, index) => ({
    key: labRows[index]!.leader.id,
    ...labelBox(star, leaders[index - 1]),
  }));

  return (
    <div className={timeline.rowChart} data-capture-exclude>
      <div className={timeline.rowChartHead}>
        <h3>Labs</h3>
        <p aria-live="polite">
          {pointed ? (
            <>
              <strong>{pointed.model.name}</strong> · {pointed.model.score.toFixed(1)}
            </>
          ) : (
            <>
              {labRows.length === LEADING_LAB_COUNT && `Top ${LEADING_LAB_COUNT} with `}
              {LAB_MINIMUM_MODELS + 1}+ models · Best {MODELS_PER_LAB} per lab
            </>
          )}
        </p>
        <span>Intelligence Index</span>
      </div>
      <SkyFigure
        layout={layout}
        height={height}
        bounds={bounds}
        sky={false}
        textEdges="both"
        stars={stars}
        pick={{
          stars,
          names: labels,
          onPoint: (key) => point(key == null ? null : byId.get(key)!.model),
          onPick: (key) => {
            const model = key == null ? null : byId.get(key)!.model;
            point(model);
            onPick(model);
          },
        }}
        flare={pointed?.model.id ?? null}
        label="Labs: each leading lab's strongest models by Intelligence Index"
        role="group"
        onLeave={() => point(null)}
        underlay={
          <>
            {leaders.length > 1 && (
              <g opacity={focusLab == null ? 1 : QUIET.mark}>
                <RankCurve
                  stars={leaders}
                  start={bounds.left}
                  top={bounds.top}
                  bottom={bounds.bottom}
                />
              </g>
            )}
            <defs>
              <RankTrailGradient id={trailId} />
              {focusLab != null && (
                <RankTrailGradient
                  id={`${trailId}-active`}
                  highlight={providerChartColor(focusLab)}
                />
              )}
            </defs>
            {leaders.map(({ x, y }, index) => {
              const { provider } = labRows[index]!.leader;
              return (
                <rect
                  key={provider}
                  x={bounds.left}
                  y={y - 0.5}
                  width={x - bounds.left}
                  height={1}
                  shapeRendering="crispEdges"
                  fill={focusLab === provider ? `url(#${trailId}-active)` : `url(#${trailId})`}
                  opacity={quiet(provider) ? QUIET.mark : 1}
                />
              );
            })}
          </>
        }
      >
        <XAxisTicks
          ticks={ticks}
          xPoint={x}
          y={bounds.bottom}
          format={String}
          readings={guide == null ? [] : [guide.reading]}
          labelMinGap={30}
          keyPrefix="labs"
        />
        <StarMarks stars={stars} />
        {pointed == null || guide == null ? null : (
          <XAxisGuides
            color={providerChartColor(pointed.model.provider)}
            bottom={bounds.bottom}
            guides={[guide]}
          />
        )}
        {labRows.map(({ leader, models }, index) => {
          const lab = providerDisplayName(leader.provider);
          return (
            <TimelineRow
              key={leader.provider}
              box={labels[index]!}
              point={leader}
              name={lab}
              label={`${lab}, ${leader.name}, Intelligence Index ${leader.score.toFixed(1)}`}
              dimmed={quiet(leader.provider)}
              pressed={models.some((model) => model.id === pickedId)}
              onFocus={() => {
                setFocusedRow(index);
                onPoint(leader);
              }}
              onBlur={() => {
                setFocusedRow(null);
                point(null);
              }}
              onPick={() => onPick(leader)}
            >
              <span className={timeline.model}>{leader.name}</span>
            </TimelineRow>
          );
        })}
      </SkyFigure>
    </div>
  );
});

/** The leading labs ranked by their strongest model released by `end` with the evidence support a record needs, each with its strongest such models, strongest first. */
function rankLabs(points: TimelinePoint[], end: number): LabRow[] {
  const supported = points
    .filter((point) => Date.parse(point.releaseDate) <= end && hasRecordSupport(point))
    .sort((a, b) => b.score - a.score || a.releaseDate.localeCompare(b.releaseDate));
  return leadingLabs(points)
    .flatMap((lab) => {
      const models = supported
        .filter((point) => point.provider === lab.provider)
        .slice(0, MODELS_PER_LAB);
      return models.length ? [{ leader: models[0]!, models }] : [];
    })
    .sort((a, b) => b.leader.score - a.leader.score);
}
