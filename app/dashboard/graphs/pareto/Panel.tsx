/** One comparison surface owns its shareable performance, evidence, and resource selections, plotting published scores or selected benchmarks against measured resources or published resource scores. */

import { memo, useMemo } from "react";

import { canonicalModelKey } from "../../../../src/model-atlas/identity/normalization";
import { collapsedModels } from "../../../../src/model-atlas/stats/model-variants";
import type { ModelAtlasModel, ModelAtlasPayload } from "../../../../src/model-atlas/stats/types";
import { captureFileToken } from "../../capture/png";
import { scoreAxisScale } from "../../plot/axis-scale";
import { SCATTER_CHART_MARGIN } from "../../plot/geometry";
import { ResearchRegion } from "../../ResearchRegions";
import { capabilityNames } from "../../shared/benchmark-display";
import { formatScore } from "../../shared/format";
import { modelName } from "../../shared/model-display";
import { modelSearchDocument } from "../../shared/model-filters";
import { modelSuggestionRow } from "../../shared/ModelSuggestions";
import { updateDashboardUrl, useUrlState } from "../../use-url-state";
import { ChartFind, type FindableModels, termTargets, useChartFind } from "../ChartFind";
import { ChartToggle } from "../ChartToggle";
import {
  automaticResourceKeys,
  benchmarkCorrelations,
  isNormalizedAlone,
  isScoreAxis,
  PARETO_AXIS_KEYS,
  paretoBenchmarkOptions,
  type ParetoRow,
  paretoRows,
  positiveMetric,
  readsAsPoints,
  referenceParetoRows,
  strongestRowByFamily,
} from "./analysis";
import { BenchmarkSelect } from "./BenchmarkSelect";
import { comparedModels } from "./common-evidence";
import { CommonEvidence } from "./CommonEvidence";
import { formatTooltipNumber } from "./format";
import {
  paretoAxisConfig,
  paretoAxisConfigFor,
  paretoAxisDescription,
  paretoAxisMetricLabel,
  paretoReadoutFacts,
  paretoScoreAxisScale,
  paretoXAxisScale,
} from "./presentation";
import { ParetoScatterPlot } from "./ScatterPlot";

import styles from "../graphs.module.css";

/** The find field offers one model per family, whose every plotted effort a match lights. */
const FINDABLE_FAMILIES: FindableModels<ModelAtlasModel> = {
  describe: modelSuggestionRow,
  publishedId: (model) => model.id ?? model.name,
  matchKey: canonicalModelKey,
};

type ParetoPanelProps = {
  payload: ModelAtlasPayload;
  models: ModelAtlasModel[];
  /** Every reasoning variant through the dashboard filters, for the evidence; `models` itself while the plot shows variants. */
  variantModels: ModelAtlasModel[];
  referenceModels: ModelAtlasModel[];
  showVariants: boolean;
};

export const ParetoPanel = memo(function ParetoPanel({
  payload,
  models,
  variantModels,
  referenceModels,
  showVariants,
}: ParetoPanelProps) {
  const [performance, setPerformance] = useUrlState("performance");
  const [benchmarkKeys] = useUrlState("benchmark");
  const [axisKey, setAxisKey] = useUrlState("axes");
  const portfolio = payload.metadata.scoring.benchmark_portfolio;
  const benchmarkRows = useMemo(
    () => paretoRows(models, portfolio, axisKey),
    [models, portfolio, axisKey],
  );
  const referenceRows = useMemo(
    () => referenceParetoRows(referenceModels, portfolio, axisKey),
    [referenceModels, portfolio, axisKey],
  );
  const benchmarkOptions = useMemo(
    () =>
      paretoBenchmarkOptions(benchmarkRows).map((option) => {
        if (isScoreAxis(axisKey)) return option;
        const measured = benchmarkRows.find(
          (row) =>
            row.baseBenchmarkKey === option.key &&
            positiveMetric(paretoAxisConfig[axisKey].get(row)),
        );
        const unit = measured?.resourcePolicy?.unit === "total" ? "full run" : "per task";
        const measure =
          axisKey === "tokens" ? "Total tokens" : axisKey === "cost" ? "Cost" : "Time";
        return {
          ...option,
          detail: measured
            ? `${measure} · ${unit}`
            : `No measured ${paretoAxisConfig[axisKey].shortLabel.toLowerCase()}`,
        };
      }),
    [benchmarkRows, axisKey],
  );
  const correlations = useMemo(() => benchmarkCorrelations(referenceRows), [referenceRows]);
  const activeKeys = useMemo(() => {
    if (performance !== "benchmarks") {
      return automaticResourceKeys(referenceRows, axisKey);
    }
    const available = new Set(benchmarkOptions.map((option) => option.key));
    return benchmarkKeys == null
      ? [...available]
      : benchmarkKeys.filter((key) => available.has(key));
  }, [performance, referenceRows, axisKey, benchmarkKeys, benchmarkOptions]);
  const publishedPerformance = performance !== "benchmarks";
  const resourceAxis = !isScoreAxis(axisKey);
  const aggregate = activeKeys.length > 1;
  const needsEvidence = resourceAxis || !publishedPerformance;
  const selection = useMemo(
    () => ({ referenceRows, benchmarkKeys: activeKeys, performance, axisKey }),
    [referenceRows, activeKeys, performance, axisKey],
  );
  const comparison = useMemo(
    () => comparedModels(models, benchmarkRows, selection),
    [models, benchmarkRows, selection],
  );
  const { rows } = comparison;
  // The evidence lists every reasoning variant even while the plot shows one star per model, so each model's row counts and compares all its efforts.
  const evidence = useMemo(
    () =>
      variantModels === models
        ? comparison
        : comparedModels(variantModels, paretoRows(variantModels, portfolio, axisKey), selection),
    [variantModels, models, comparison, portfolio, axisKey, selection],
  );
  const axisConfig = useMemo(() => paretoAxisConfigFor(axisKey, aggregate), [axisKey, aggregate]);
  const documents = useMemo(
    () =>
      [...strongestRowByFamily(rows).values()].map((row) => {
        const model = { ...row.model, reasoning_effort: null };
        return modelSearchDocument(model, model);
      }),
    [rows],
  );
  const find = useChartFind("pareto-find", documents, FINDABLE_FAMILIES);
  const snapshotDocuments = useMemo(
    () => collapsedModels(referenceModels).map((model) => modelSearchDocument(model, model)),
    [referenceModels],
  );
  // A part that names no plotted model names the snapshot's best match and why the chart leaves it out.
  const nothingFound = (part: string) => {
    const missing = termTargets(part, snapshotDocuments, modelSuggestionRow)[0];
    if (missing == null) return "No model matches.";
    const family = canonicalModelKey(missing);
    return models.some((model) => canonicalModelKey(model) === family)
      ? `${modelName(missing)} has no data for these axes.`
      : `${modelName(missing)} is hidden by the dashboard filters.`;
  };
  const singleKey = activeKeys[0];
  const pointScore = !aggregate && readsAsPoints(singleKey);
  const normalizedScore = !publishedPerformance && (aggregate || isNormalizedAlone(singleKey));
  const selectedLabel =
    benchmarkOptions.find((option) => option.key === singleKey)?.label ?? "Benchmark";
  const evidenceSummary =
    activeKeys.length <= 3
      ? benchmarkOptions
          .filter((option) => activeKeys.includes(option.key))
          .map((option) => option.label)
          .join(", ")
      : `${activeKeys.length} benchmarks and indexes`;
  const yLabel = publishedPerformance
    ? `${capabilityNames[performance]} Score`
    : normalizedScore
      ? "Normalized Performance"
      : `${selectedLabel} Score`;
  const xLabel = paretoAxisMetricLabel(axisKey, aggregate, rows);
  const formatScoreTick =
    publishedPerformance || normalizedScore
      ? (value: number) => value.toFixed(0)
      : pointScore
        ? formatScore
        : (value: number) => `${value.toFixed(0)}%`;
  const scoreValues = rows.map((row) => row.score);
  const yAxis =
    publishedPerformance || normalizedScore
      ? scoreAxisScale(scoreValues, { formatTick: (value) => value.toFixed(0) })
      : paretoScoreAxisScale(scoreValues, pointScore);
  const chartMetric = useMemo(
    () => ({
      // Resource steps read as "6.3× cost"; score axes keep their own names.
      noun: isScoreAxis(axisKey)
        ? axisConfig.shortLabel
        : paretoAxisConfig[axisKey].shortLabel.toLowerCase(),
      get: (row: ParetoRow) => axisConfig.get(row)!,
      format: isScoreAxis(axisKey) ? formatTooltipNumber : axisConfig.format,
      xHigherIsBetter: axisConfig.xHigherIsBetter,
      logarithmic: axisConfig.logarithmic,
    }),
    [axisConfig, axisKey],
  );
  const xAxis = paretoXAxisScale(rows.map(chartMetric.get), axisKey, axisConfig);
  const evidenceLabel = publishedPerformance
    ? "automatic"
    : benchmarkKeys == null
      ? "all"
      : activeKeys.join("-") || "none";
  const captureFileName = `model-atlas-pareto-${performance}-${axisKey}${needsEvidence ? `-${captureFileToken(evidenceLabel)}` : ""}`;
  const explanation = publishedPerformance
    ? `Published ${yLabel}, which includes supported estimates and coverage adjustments${resourceAxis ? `, vs. ${aggregate ? "median-relative" : "measured"} resources from ${evidenceSummary || "selected evidence"}` : ""}.`
    : normalizedScore
      ? `${evidenceSummary}: performance normalized to the full reference population, with index overlap removed.`
      : null;
  const emptyMessage =
    activeKeys.length === 0 && needsEvidence && !publishedPerformance
      ? "Select an evidence source."
      : `No models have both ${yLabel} and ${axisConfig.shortLabel}. Change the evidence, axis, or filters.`;
  // Pareto's left margin also holds its score spread beside the tick labels.
  const plotMargin = { ...SCATTER_CHART_MARGIN, left: 76, right: 20 };
  const note = rows.length > 0 ? paretoAxisDescription(axisKey, aggregate, rows[0]) : null;
  return (
    <ResearchRegion
      id="pareto"
      className={styles.section}
      plane={styles.panel}
      capture={{ title: "Performance tradeoffs", fileName: captureFileName }}
    >
      {/* Each axis's choice sits on the chart edge it controls: performance over the y-axis, the resource under the x-axis. */}
      <div className={styles.figureTop}>
        <div className={styles.axisControl}>
          <BenchmarkSelect
            options={benchmarkOptions}
            selectedKeys={activeKeys}
            correlationByBenchmark={correlations}
            performance={{ value: performance, onChange: setPerformance }}
            onChange={(keys) => updateDashboardUrl({ performance: "benchmarks", benchmark: keys })}
          />
          {rows.length === 0 ? null : (
            <ChartFind
              label="Locate models on the Pareto chart"
              find={find}
              nothingFound={nothingFound}
            />
          )}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className={styles.emptyChart} role="status">
          {emptyMessage}
        </p>
      ) : (
        <ParetoScatterPlot
          rows={[...rows].sort((left, right) => left.score - right.score)}
          metric={chartMetric}
          xDomain={xAxis.domain}
          xTicks={xAxis.ticks}
          yDomain={yAxis.domain}
          yTicks={yAxis.ticks}
          yAxisLabel={yLabel}
          formatScore={formatScoreTick}
          margin={plotMargin}
          keyPrefix={`pareto-${performance}-${axisKey}-${activeKeys.join("-")}`}
          ariaLabel={`${yLabel} versus ${xLabel}${axisConfig.logarithmic ? " (logarithmic)" : ""} scatter plot`}
          getFacts={(row) => paretoReadoutFacts(row, axisConfig, chartMetric.noun, performance)}
          connectReasoningVariants={showVariants}
          matches={find.matches}
          located={find.located}
        />
      )}
      <div className={styles.figureFoot}>
        <div className={`${styles.axisControl} ${styles.axisControlX}`}>
          <ChartToggle
            legend="X axis"
            // Each choice names what the axis would plot: a ratio such as Cost× across several benchmarks, the measured amount for one.
            options={PARETO_AXIS_KEYS.map((key) => ({
              key,
              label: paretoAxisConfigFor(key, aggregate).shortLabel,
            }))}
            selectedKey={axisKey}
            onSelect={setAxisKey}
          />
        </div>
      </div>
      {/* The caption and evidence read on the page; an exported image is the figure alone. */}
      <div className={styles.figureCaption} data-capture-exclude>
        {rows.length > 0 && explanation != null ? <p>{explanation}</p> : null}
        {note == null ? null : <p className={styles.captionNote}>{note}</p>}
      </div>
      {rows.length > 0 && needsEvidence && aggregate ? (
        <CommonEvidence
          comparison={evidence}
          benchmarkOptions={benchmarkOptions}
          activeBenchmarkKeys={activeKeys}
          axisKey={axisKey}
          publishedPerformance={publishedPerformance}
        />
      ) : null}
    </ResearchRegion>
  );
});
