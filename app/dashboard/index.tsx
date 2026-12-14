"use client";

/** Client dashboard composition: the hero sky, the research rail, the Leaderboard, Pareto, and Timeline regions in index order, and the model sheet over them. */

import { type ComponentProps, useDeferredValue, useMemo } from "react";

import { modelsForVariantDisplay } from "../../src/model-atlas/stats/model-variants";
import type { ModelAtlasModel, ModelAtlasPayload } from "../../src/model-atlas/stats/types";
import { ModelAtlasHeader } from "../shared/ModelAtlasHeader";
import { DashboardLeaderboard } from "./DashboardLeaderboard";
import { GlobalModelControls } from "./GlobalModelControls";
import { type ChartData, chartData } from "./graphs/chart-data";
import { DuelsPanel } from "./graphs/duels/Panel";
import { EffortPanel } from "./graphs/effort/Panel";
import { ParetoPanel } from "./graphs/pareto/Panel";
import { SpectraPanel } from "./graphs/spectra/Panel";
import { TimelinePanel } from "./graphs/timeline/Panel";
import { useLivePayload } from "./live-payload";
import { ModelSheet } from "./model-sheet/ModelSheet";
import { ResearchRail, useRegionChart } from "./ResearchRegions";
import {
  filterByEfforts,
  filterByGlobalModelFilters,
  type GlobalModelFilters,
  listsEfforts,
  providerOptions,
} from "./shared/model-filters";
import { signaturePopulation } from "./signature/models";
import { ModelSearchButton, ModelSignature } from "./signature/ModelSignature";
import { useUrlState } from "./use-url-state";

import graphStyles from "./graphs/graphs.module.css";

export function Dashboard() {
  const [q] = useUrlState("q");
  const [provider] = useUrlState("provider");
  const [maxCost] = useUrlState("max-cost");
  const [rank] = useUrlState("rank");
  const [days] = useUrlState("days");
  const [efforts] = useUrlState("efforts");
  const filters = useMemo<GlobalModelFilters>(
    () => ({ q, provider, "max-cost": maxCost, rank, days, efforts }),
    [q, provider, maxCost, rank, days, efforts],
  );
  const { payload, errorMessage, refreshPayload } = useLivePayload();
  const showReasoningVariants = listsEfforts(efforts);

  const referenceModels = useMemo(() => payload?.models ?? [], [payload]);
  // Listed efforts keep their own variants, while the best effort per model stands for every effort.
  const displayPayload = useMemo(() => {
    if (payload == null) {
      return null;
    }
    const models = modelsForVariantDisplay(
      payload.models,
      showReasoningVariants,
      payload.benchmark_observations,
    );
    return { ...payload, models: filterByEfforts(models, (model) => model, efforts) };
  }, [payload, showReasoningVariants, efforts]);
  const providerChoices = useMemo(() => providerOptions(referenceModels), [referenceModels]);
  const isInitialLoading = payload == null && errorMessage == null;
  const regions = useRegionPopulations(
    displayPayload,
    referenceModels,
    filters,
    showReasoningVariants,
  );
  // The charts read results from the leaderboard's rows, which are shaped once per snapshot, so they take the snapshot itself rather than its variant display.
  const charts = useMemo(
    () =>
      payload == null || regions.payload == null
        ? null
        : chartData(payload, regions.modelRows, regions.variantModels),
    [payload, regions.payload, regions.modelRows, regions.variantModels],
  );

  // The hero and the leaderboard keep their places while the payload arrives, so neither remounts when the rail and the analyses join them.
  return (
    <main className="dashboard-main" aria-busy={isInitialLoading}>
      <ModelAtlasHeader page="dashboard">
        {regions.signature.referenceModels.length > 0 && <ModelSearchButton />}
      </ModelAtlasHeader>
      <div className={graphStyles.atlas} data-capture-theme>
        <ModelSignature
          {...regions.signature}
          loading={regions.payload == null && errorMessage == null}
          retry={payload == null && errorMessage != null ? refreshPayload : null}
        />
        {payload != null && regions.payload != null ? (
          <ResearchRail>
            <GlobalModelControls
              filters={filters}
              models={referenceModels}
              fetchedAt={payload.fetched_at_epoch_seconds}
              providerChoices={providerChoices}
            />
          </ResearchRail>
        ) : null}
        <LeaderboardRegion
          charts={charts}
          payload={payload}
          errorMessage={errorMessage}
          isLoading={isInitialLoading}
          filters={filters}
        />
        {regions.payload != null && charts != null ? (
          <ParetoRegion
            charts={charts}
            payload={regions.payload}
            models={regions.models}
            variantModels={regions.variantModels}
            referenceModels={regions.referenceModels}
            showVariants={showReasoningVariants}
          />
        ) : null}
        {regions.payload != null ? <TimelinePanel currentModels={regions.referenceModels} /> : null}
      </div>
      <ModelSheet payload={payload} />
    </main>
  );
}

/**
 * The populations the hero and the analyses draw, filtered from deferred copies of the payload and filters so typing never waits on them.
 * `payload` stays `null` until the deferred copy has the snapshot.
 */
function useRegionPopulations(
  displayPayload: ModelAtlasPayload | null,
  referenceModels: ModelAtlasModel[],
  filters: GlobalModelFilters,
  showReasoningVariants: boolean,
) {
  const payload = useDeferredValue(displayPayload);
  const reference = useDeferredValue(referenceModels);
  const deferredFilters = useDeferredValue(filters);
  const showVariants = useDeferredValue(showReasoningVariants);
  const observedAt = payload?.fetched_at_epoch_seconds ?? null;
  // The payload already holds the displayed variants, so filtering keeps the chosen variant display.
  const models = useMemo(
    () =>
      filterByGlobalModelFilters(
        payload?.models ?? [],
        (model) => model,
        deferredFilters,
        observedAt,
      ),
    [payload, deferredFilters, observedAt],
  );
  // Pareto's evidence and Effort list every chosen effort's variant whatever the display shows, through the same filters.
  const variantModels = useMemo(
    () =>
      showVariants
        ? models
        : filterByGlobalModelFilters(
            filterByEfforts(
              modelsForVariantDisplay(reference, true),
              (model) => model,
              deferredFilters.efforts,
            ),
            (model) => model,
            deferredFilters,
            observedAt,
          ),
    [showVariants, models, reference, deferredFilters, observedAt],
  );
  // Spectra and Duels plot one row per model whatever the display shows, as the leaderboard does with variants collapsed.
  const modelRows = useMemo(
    () =>
      showVariants
        ? filterByGlobalModelFilters(
            modelsForVariantDisplay(reference, false, payload?.benchmark_observations),
            (model) => model,
            deferredFilters,
            observedAt,
          )
        : models,
    [showVariants, models, reference, payload?.benchmark_observations, deferredFilters, observedAt],
  );
  const signature = useMemo(
    () => signaturePopulation({ shownModels: models, referenceModels: reference, showVariants }),
    [models, reference, showVariants],
  );
  return { payload, referenceModels: reference, models, modelRows, variantModels, signature };
}

/** The table holds the Leaderboard region until the charts' data arrives, whichever chart is chosen. */
function LeaderboardRegion({
  charts,
  ...table
}: ComponentProps<typeof DashboardLeaderboard> & { charts: ChartData | null }) {
  const { chosen } = useRegionChart("leaderboard");
  if (charts == null) return <DashboardLeaderboard {...table} />;
  switch (chosen) {
    case "leaderboard":
      return <DashboardLeaderboard {...table} />;
    case "spectra":
      return <SpectraPanel data={charts} />;
    case "duels":
      return <DuelsPanel data={charts} />;
    default:
      return chosen satisfies never;
  }
}

function ParetoRegion({
  charts,
  ...pareto
}: ComponentProps<typeof ParetoPanel> & { charts: ChartData }) {
  const { chosen } = useRegionChart("pareto");
  switch (chosen) {
    case "pareto":
      return <ParetoPanel {...pareto} />;
    case "effort":
      return <EffortPanel data={charts} />;
    default:
      return chosen satisfies never;
  }
}
