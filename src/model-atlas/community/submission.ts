/** Wire contract shared by the ranking submitter, the public proxy and the checkpoint writer. */

export const RANKING_SUBMISSION_PATH = "/api/community/rankings";
export const BEARER_REQUIRED = "A valid bearer token is required";
export const PUBLICATION_UNCONFIRMED =
  "Unable to confirm ranking publication; retry the identical submission";

/** Extract the credential without authenticating it: "Bearer TOKEN" → "TOKEN". Only the writer verifies it. */
export function bearerToken(authorization: string | undefined): string | undefined {
  return authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
}
