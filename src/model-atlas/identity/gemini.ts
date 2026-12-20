/** Gemini identity rules reconcile sources that shorten generation 4's element names, as Google does from Gemini Helium on, with the numbered names the catalog keeps. */

/** Restores the generation, keeping an effort that follows it: `"google/gemini-neon-high"` → `"google/gemini-4-neon-high"`. Helium launched without a number, so it and any later element keep the name they have. */
export function canonicalGeminiToken(token: string): string {
  return token.replace(/(^|[/-])gemini-(?=(?:argon|carbon|hydrogen|neon)(?:-|$))/, "$1gemini-4-");
}
