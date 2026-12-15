/** Forward authenticated submissions to the Cloud Run writer that owns SQLite checkpoint publication. */

import {
  BEARER_REQUIRED,
  bearerToken,
  PUBLICATION_UNCONFIRMED,
  RANKING_SUBMISSION_PATH,
} from "../../../../src/model-atlas/community/submission";
import { NO_STORE_HEADERS } from "../../cache-headers";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  const writerUrl = process.env.MODEL_ATLAS_COMMUNITY_WRITER_URL;
  if (!writerUrl) {
    return Response.json(
      { errors: ["Community index submissions are not configured"] },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
  const authorization = request.headers.get("authorization") ?? "";
  // Reject anonymous requests before buffering their bodies or calling the writer.
  if (!bearerToken(authorization)) {
    return Response.json({ errors: [BEARER_REQUIRED] }, { status: 401, headers: NO_STORE_HEADERS });
  }
  try {
    const response = await fetch(new URL(RANKING_SUBMISSION_PATH, writerUrl), {
      method: "POST",
      headers: {
        Authorization: authorization,
        "Content-Type": "application/json",
      },
      body: await request.text(),
      signal: AbortSignal.timeout(280_000),
    });
    return new Response(response.body, {
      status: response.status,
      headers: { ...NO_STORE_HEADERS, "Content-Type": "application/json" },
    });
  } catch {
    return Response.json(
      { errors: [PUBLICATION_UNCONFIRMED] },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
