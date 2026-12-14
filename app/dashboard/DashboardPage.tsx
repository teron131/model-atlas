/** The dashboard shell starts downloading the snapshot beside its scripts and seeds the controls from the request URL. */

import { preload } from "react-dom";

import { Dashboard } from ".";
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
  return (
    <>
      <link rel="alternate" type="application/json" title="Model Atlas scores" href="/score" />
      <link rel="alternate" type="application/json" title="Model Atlas core table" href="/core" />
      <link
        rel="alternate"
        type="application/json"
        title="Model Atlas benchmarks"
        href="/benchmarks"
      />
      <DashboardUrlProvider url={`/${section ?? ""}?${search}`}>
        <Dashboard />
      </DashboardUrlProvider>
    </>
  );
}
