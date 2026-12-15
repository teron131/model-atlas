/** Resolves where a model's logo comes from: the creator logo Artificial Analysis publishes, else the models.dev logo of the model's provider; caching drops a source that cannot be fetched. */

const MODELS_DEV_LOGO_BASE_URL = "https://models.dev/logos";

// Model creators whose models.dev provider id differs from their own slug.
const MODELS_DEV_PROVIDER_BY_CREATOR: Record<string, string> = {
  "agnes-ai": "agnes",
  "ai21-labs": "ai21",
  // models.dev lists Amazon's own models under their Nova brand.
  amazon: "nova",
  fireworks: "fireworks-ai",
  "meta-llama": "meta",
  "microsoft-azure": "azure",
  mistralai: "mistral",
  qwen: "alibaba",
  snowflake: "snowflake-cortex",
  "x-ai": "xai",
  "z-ai": "zai",
};

/**
 * The key a provider's logo is cached and published under: the icon generator, the logo cache's file names, `/api/logos/<key>`, and the dashboard's brand colors all resolve a provider through it.
 * Lowercases, turns each run of characters outside `a-z0-9._-` into one hyphen, and trims hyphens at both ends: `" Meta AI (Llama) "` → `"meta-ai-llama"`.
 */
export function providerAssetKey(provider: string | null | undefined): string {
  return String(provider ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function nonEmptyString(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const normalizedValue = value.trim();
  return normalizedValue.length > 0 ? normalizedValue : null;
}

/** Unlike a local asset key, a models.dev slug treats punctuation as a separator: "A.B" → "a-b". */
function normalizeProvider(provider: string | null | undefined): string | null {
  const providerValue = nonEmptyString(provider);
  if (!providerValue) {
    return null;
  }
  const normalizedProvider = providerValue
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalizedProvider.length > 0 ? normalizedProvider : null;
}

/** The logo a model shows before caching: its Artificial Analysis creator logo, which the scraper stores as an absolute URL, else its provider's models.dev logo, else none. */
export function resolveModelLogo(options: {
  provider?: string | null;
  artificialAnalysisLogo?: string | null;
}): string {
  return nonEmptyString(options.artificialAnalysisLogo) ?? modelsDevLogoUrl(options.provider) ?? "";
}

/** models.dev answers any provider id it does not list with one shared placeholder, so the cache compares fetched logos against `modelsDevPlaceholderFor()` rather than trusting a successful response. */
export function modelsDevLogoUrl(provider: string | null | undefined): string | null {
  const normalizedProvider = normalizeProvider(provider);
  if (!normalizedProvider) {
    return null;
  }
  const modelsDevProvider =
    MODELS_DEV_PROVIDER_BY_CREATOR[normalizedProvider] ?? normalizedProvider;
  return `${MODELS_DEV_LOGO_BASE_URL}/${modelsDevProvider}.svg`;
}

/** For a models.dev logo URL, the URL of the placeholder it serves for providers it does not list; `null` for any other source. */
export function modelsDevPlaceholderFor(source: string): string | null {
  return source.startsWith(`${MODELS_DEV_LOGO_BASE_URL}/`)
    ? `${MODELS_DEV_LOGO_BASE_URL}/model-atlas-unlisted-provider.svg`
    : null;
}
