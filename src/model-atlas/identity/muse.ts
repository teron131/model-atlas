/** Muse identity rules reconcile Wonder's 1.0 label in normalized tokens while preserving other versions and product tiers. */

/** Drops the `-1-0` after Wonder's name, keeping an effort or tier that follows it: `"meta/muse-wonder-1-0-high"` → `"meta/muse-wonder-high"`. */
export function canonicalMuseToken(token: string): string {
  return token.replace(/(^|\/)muse-wonder-1-0(?=-|$)/, "$1muse-wonder");
}
