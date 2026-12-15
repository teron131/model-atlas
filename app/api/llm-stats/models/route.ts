/** Ranked models with their selection columns, using the leaderboard's representative effort unless `efforts=all` requests every listed effort. */

import { leaderboardDisplay, publicJsonResponse } from "../../public-json";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET(request: Request) {
  return publicJsonResponse(request, { kind: "models", display: leaderboardDisplay(request) });
}
