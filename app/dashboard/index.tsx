"use client";

/** Client dashboard composition: the hero sky, the research rail, the Leaderboard, Pareto, and Timeline regions in index order, and the model sheet over them. */

import { type ComponentProps, useDeferredValue, useMemo } from "react";

import type { ModelAtlasPayload } from "../../src/model-atlas/stats/types";
import { ModelAtlasHeader } from "../shared/ModelAtlasHeader";
import { DashboardLeaderboard } from "./DashboardLeaderboard";
import { GlobalModelControls } from "./GlobalModelControls";
import { type ChartData, prepareChartData } from "./graphs/chart-data";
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
import { leaderboardRows } from "./table/leaderboard-rows";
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
  const providerChoices = useMemo(() => providerOptions(referenceModels), [referenceModels]);
  const isInitialLoading = payload == null && errorMessage == null;
  const regions = useRegionPopulations(payload, filters);
  // On refresh the charts take the new snapshot's results while the deferred filters and populations catch up.
  const chartPayload = regions.payload == null ? null : payload;
  const chartsFor = useMemo(() => chartPayload && prepareChartData(chartPayload), [chartPayload]);
  const charts = useMemo(
    () => chartsFor && chartsFor(regions.modelRows, regions.variantModels),
    [chartsFor, regions.modelRows, regions.variantModels],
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
function useRegionPopulations(snapshot: ModelAtlasPayload | null, filters: GlobalModelFilters) {
  const payload = useDeferredValue(snapshot);
  const reference = useMemo(() => payload?.models ?? [], [payload]);
  const deferredFilters = useDeferredValue(filters);
  const showVariants = listsEfforts(deferredFilters.efforts);
  const observedAt = payload?.fetched_at_epoch_seconds ?? null;
  // Spectra and Duels always plot the leaderboard's best-effort rows, even when the table lists efforts.
  const modelRows = useMemo(
    () =>
      filterByGlobalModelFilters(
        leaderboardRows(payload, false),
        (row) => row.model,
        deferredFilters,
        observedAt,
      ).map((row) => row.model),
    [payload, deferredFilters, observedAt],
  );
  // Pareto's evidence and Effort always list the chosen variants, with the effort selection applied before the rank limit.
  const variantModels = useMemo(
    () =>
      filterByGlobalModelFilters(
        filterByEfforts(
          leaderboardRows(payload, true),
          (row) => row.model,
          deferredFilters.efforts,
        ),
        (row) => row.model,
        deferredFilters,
        observedAt,
      ).map((row) => row.model),
    [payload, deferredFilters, observedAt],
  );
  const models = showVariants ? variantModels : modelRows;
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
