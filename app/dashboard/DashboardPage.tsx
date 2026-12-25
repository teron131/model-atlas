/** The dashboard shell starts downloading the snapshot and the Timeline's points beside its scripts and seeds the controls from the request URL. */

import { preload } from "react-dom";

import { Dashboard } from ".";
import { TIMELINE_CHART_PATH } from "./graphs/timeline/chart-data";
import { DASHBOARD_PAYLOAD_PATH } from "./payload-cache";
import type { DashboardSection } from "./url-state";
import { DashboardUrlProvider } from "./use-url-state";

export async function DashboardPage({
  section,
  searchParams,
}: {
  section: DashboardSection | null;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const selections = await searchParams;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(selections)) {
    for (const item of Array.isArray(value) ? value : value == null ? [] : [value]) {
      search.append(key, item);
    }
  }
  // The data stays out of this per-request document so the CDN and the browser can cache it; it is most of a first visit's download.
  preload(DASHBOARD_PAYLOAD_PATH, { as: "fetch", crossOrigin: "anonymous" });
  // The opening waits for the Timeline too, whose small response would otherwise be asked for only after the snapshot's.
  preload(TIMELINE_CHART_PATH, { as: "fetch", crossOrigin: "anonymous" });
  return (
    <>
      <link
        rel="alternate"
        type="application/json"
        title="Model Atlas scores"
        href="/api/llm-stats"
      />
      <link
        rel="alternate"
        type="application/json"
        title="Model Atlas core table"
        href="/api/llm-stats/models"
      />
      <link
        rel="alternate"
        type="application/json"
        title="Model Atlas benchmarks"
        href="/api/llm-stats/benchmarks"
      />
      <DashboardUrlProvider url={`/${section ?? ""}?${search}`}>
        <Dashboard />
      </DashboardUrlProvider>
    </>
  );
}
