/** DeepSeek identity rules reconcile other spellings with DeepSeek's own, which gives every version its V and every dated release its month and day only. */

/** Restores the V between a leading "DeepSeek" and its version number: `"DeepSeek 4.1 Flash"` → `"DeepSeek V4.1 Flash"`. */
export function canonicalDeepSeekName(value: string): string {
  return value.replace(/^deepseek\s+(?=\d)/i, "DeepSeek V");
}

/** Drops the year from a dated release: `"deepseek-v4-1-flash-20261214-max"` → `"deepseek-v4-1-flash-1214-max"`. */
export function canonicalDeepSeekToken(token: string): string {
  return token.replace(/((?:^|\/)deepseek-.*?-)20\d{2}(?=\d{4}(?:-|$))/, "$1");
}
