/** Capture the dashboard's first screen, each research section's screen, the Spectra chart, and a two-model comparison card for the README from the live data under placeholders, so the images show the interface without dating: scores drift by fixed pseudo-random amounts, models are lettered by the drifted rank, the top rows take a fixed mix of labs, labs keep their real colours under lettered marks, and every data value is blurred; the capture fails rather than saving the CSS fallback when headless Chromium cannot draw the WebGL sky. */

import { chromium } from "playwright";

import { WIDE_ARTIFACT_WIDTH } from "../app/dashboard/capture/png";
import type { TimelinePoint } from "../app/dashboard/graphs/timeline/chart-data";
import { providerDisplayName, providerLogo } from "../app/dashboard/shared/provider-theme";
import { providerIdentityKey } from "../src/model-atlas/identity/provider";
import type { ModelAtlasPayload } from "../src/model-atlas/stats/types";

// TypeScript's DOM library omits the map methods the CSS Custom Highlight API gives this registry.
declare global {
  interface HighlightRegistry extends Map<string, Highlight> {}
}

const SITE = "https://llmstats.vercel.app";
const ASSETS = ".github/assets";
const SCREEN = { width: 1440, height: 900 };
// The planet's grain makes a lossless capture several times larger with no visible gain.
const JPEG = { type: "jpeg", quality: 92 } as const;
// Enough to reorder models with close scores without changing the data's overall shape.
const SCORE_DRIFT = 4;
const INDEX_DRIFT = 0.03;
// The leaderboard's eight visible rows take these labs in rank order, whoever leads the live data, so the table always shows a realistic mix and no lab is crowned by a release's timing.
const TOP_ROW_LABS = [
  "anthropic",
  "openai",
  "google",
  "moonshotai",
  "openai",
  "openai",
  "anthropic",
  "deepseek",
];

const [live, liveTimeline]: [ModelAtlasPayload, TimelinePoint[]] = await Promise.all([
  readJson(`${SITE}/api/dashboard`),
  readJson(`${SITE}/api/timeline?view=chart`),
]);
const drifted = live.models.map(driftScores);
const leaders = [
  ...new Set(
    [...drifted]
      .sort((a, b) => b.scores.intelligence_score - a.scores.intelligence_score)
      .map(({ name }) => name),
  ),
];
const topRowLabs = new Map(
  TOP_ROW_LABS.flatMap((lab, index) => {
    const name = leaders[index];
    return name == null ? [] : [[name, lab] as const];
  }),
);
const dashboard = {
  ...live,
  models: drifted.map((model) => {
    const provider = model.name == null ? undefined : topRowLabs.get(model.name);
    return provider == null
      ? model
      : { ...model, provider, logo: `${SITE}${providerLogo(provider)}` };
  }),
};
const timeline = liveTimeline.map((point) => ({
  ...point,
  provider: topRowLabs.get(point.name) ?? point.provider,
  score: point.score * (1 + drift(`${point.name}:index`, INDEX_DRIFT)),
}));
const { strings, labLabels, labIcons } = placeholders(dashboard, timeline);
const anonymize = (value: unknown) =>
  JSON.stringify(value, (_key, item: unknown) =>
    typeof item === "string" ? (strings.get(item) ?? item) : item,
  );
const dashboardBody = anonymize(dashboard);
const timelineBody = anonymize(timeline);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: SCREEN,
    deviceScaleFactor: 2,
    colorScheme: "dark",
    // Reduced motion draws the sky's settled frame at once instead of playing its opening.
    reducedMotion: "reduce",
  });
  await page.route(
    (url) => url.pathname === "/api/dashboard",
    (route) => route.fulfill({ contentType: "application/json", body: dashboardBody }),
  );
  await page.route(
    (url) => url.pathname === "/api/timeline" && url.searchParams.get("view") === "chart",
    (route) => route.fulfill({ contentType: "application/json", body: timelineBody }),
  );
  await page.route(
    (url) => url.pathname.startsWith("/provider-icons/"),
    (route) => {
      const mark = labIcons.get(new URL(route.request().url()).pathname);
      // An icon no placeholder lab claims would show a real logo, so its slot stays empty instead.
      return mark == null
        ? route.abort()
        : route.fulfill({ contentType: "image/svg+xml", body: labIcon(mark) });
    },
  );
  const open = async (url: string) => {
    await page.goto(url);
    await page.waitForSelector('[data-sky="webgl"]', { timeout: 30_000 });
    await page.waitForSelector('[aria-label="Frontier roles"] > li');
    // Masked values blur past reading while keeping their shape; a number input's value is not text the highlight can reach, and a plot or a readout's figure would cut off the blur of a value flush with its edge.
    // Headless Chromium's software renderer drops the sky above a panel where a plot's opaque pinned strip lies, and a plot this wide never scrolls beneath its strip, so the strip goes without its background.
    await page.addStyleTag({
      content: `::highlight(readme-mask), .dashboard-main input[type="number"] { color: transparent; text-shadow: 0 0 0.75em rgb(231 233 241 / 0.95); } [class*="__chartWrap"] { overflow: visible !important; } [class*="__pinned"] { background: none !important; } [class*="__readout"] * { overflow: visible !important; }`,
    });
  };
  // The page answers a resize over the next frames: text re-renders, which would escape a mask set earlier, and the region being read is brought back to its place, which would undo an earlier scroll.
  const settle = () =>
    page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
  const capture = async (path: string) => {
    await settle();
    await page.evaluate(mask, Object.fromEntries(labLabels));
    await page.screenshot({ path, ...JPEG });
  };

  const align = async (id: string) => {
    await settle();
    return page.evaluate((id) => {
      const section = document.getElementById(id)!;
      section.scrollIntoView({ block: "start" });
      return section.getBoundingClientRect().bottom;
    }, id);
  };
  const captureSection = async (id: string) => {
    await page.setViewportSize(SCREEN);
    await page.waitForFunction(
      (id) => !document.querySelector(`#${id} [role="status"]:not([data-capture-exclude] *)`),
      id,
    );
    // Sections taller than the screen get a taller window, so each shot holds the whole panel with a band of sky beneath it.
    const bottom = await align(id);
    await page.setViewportSize({
      ...SCREEN,
      height: Math.max(SCREEN.height, Math.ceil(bottom) + 40),
    });
    await align(id);
    await page
      .locator(`[aria-label="Dashboard sections"] a[href="/${id}"][aria-current="location"]`)
      .waitFor();
    await capture(`${ASSETS}/${id}.jpg`);
  };
  // The hero's star labels fade out as a normal visit scrolls on, but reduced motion keeps them over every section.
  const openSections = async (url: string) => {
    await open(url);
    await page.addStyleTag({ content: "[data-sky] > span { visibility: hidden !important; }" });
  };

  await open(SITE);
  await capture(`${ASSETS}/hero.jpg`);

  // The leaderboard is shown in its Scores view at one row per model, and the charts plot every reasoning effort.
  await openSections(`${SITE}/leaderboard?view=scores`);
  await captureSection("leaderboard");
  await openSections(`${SITE}/pareto?efforts=all`);
  for (const id of ["pareto", "timeline"]) await captureSection(id);

  // The table holds Spectra's place until the chart's data arrives.
  await openSections(`${SITE}/spectra`);
  await page.waitForSelector("#spectra svg text");
  await captureSection("spectra");

  // The comparison of the top two models is shown in the layout its saved image takes, set over the whole window, since the dashboard's own export would drop the masks.
  await page.setViewportSize(SCREEN);
  await open(`${SITE}/?model=model-b&compare=model-a`);
  const sheet = page.locator('[role="dialog"][data-compare]');
  const height = await sheet.evaluate((card: HTMLElement, width) => {
    card.dataset.captureLayout = "artifact";
    card.style.cssText += `position: fixed; inset: 0 auto auto 0; width: ${width}px; max-width: none;`;
    card.querySelectorAll("[data-capture-exclude]").forEach((control) => control.remove());
    return Math.ceil(card.getBoundingClientRect().height);
  }, WIDE_ARTIFACT_WIDTH);
  await page.setViewportSize({ width: WIDE_ARTIFACT_WIDTH, height });
  await capture(`${ASSETS}/comparison.jpg`);
} finally {
  await browser.close();
}

async function readJson(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}

/** A model's effort variants share each offset, so they move together. */
function driftScores(model: ModelAtlasPayload["models"][number]) {
  const shift = (score: number, kind: string) =>
    Math.min(100, Math.max(0, score + drift(`${model.name}:${kind}`, SCORE_DRIFT)));
  const { intelligence_score, agentic_score, speed_score, value_score } = model.scores;
  return {
    ...model,
    scores: {
      intelligence_score: shift(intelligence_score, "intelligence"),
      agentic_score: shift(agentic_score, "agentic"),
      speed_score: speed_score == null ? null : shift(speed_score, "speed"),
      value_score: value_score == null ? null : shift(value_score, "value"),
    },
  };
}

/** A fixed offset in [−spread, spread] hashed from the key, so every run draws the same images. */
function drift(key: string, spread: number) {
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return ((hash >>> 0) / 2 ** 32) * 2 * spread - spread;
}

/** Letter models by Intelligence rank, so the top rows read Model A, B, and C, and letter labs the same way; labs keep their real identities, so only their marks and labels change. */
function placeholders(dashboard: ModelAtlasPayload, timeline: TimelinePoint[]) {
  const ranked = [
    ...dashboard.models
      .map(({ id, name, provider, logo, scores }) => ({
        id,
        name,
        provider,
        logo,
        score: scores.intelligence_score,
      }))
      .sort((a, b) => b.score - a.score),
    ...timeline
      .map(({ name, provider, score }) => ({ id: null, name, provider, logo: null, score }))
      .sort((a, b) => b.score - a.score),
  ];
  const strings = new Map<string, string>();
  const labLabels = new Map<string, string>();
  const labIcons = new Map<string, string>();
  const labs: string[] = [];
  let models = 0;
  for (const { id, name, provider, logo } of ranked) {
    if (name != null && !strings.has(name)) strings.set(name, `Model ${letters(models++)}`);
    const model = name == null ? null : strings.get(name);
    if (id != null && model != null) strings.set(id, model.toLowerCase().replace(" ", "-"));
    const lab = providerIdentityKey(provider);
    if (!labs.includes(lab)) labs.push(lab);
    const mark = letters(labs.indexOf(lab));
    labLabels.set(providerDisplayName(provider), `Lab ${mark}`);
    const bundled = providerLogo(provider);
    if (bundled) labIcons.set(bundled, mark);
    if (logo) labIcons.set(new URL(logo).pathname, mark);
  }
  return { strings, labLabels, labIcons };
}

/** A zero-based index as spreadsheet column letters. */
function letters(index: number): string {
  return (
    (index >= 26 ? letters(Math.floor(index / 26) - 1) : "") +
    String.fromCharCode(65 + (index % 26))
  );
}

function labIcon(mark: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#262b38"/><text x="16" y="21.5" fill="#e7e9f1" font-family="Helvetica, Arial, sans-serif" font-size="${mark.length > 1 ? 12 : 16}" font-weight="700" text-anchor="middle">${mark}</text></svg>`;
}

/**
 * Runs in the page: blur every data value and rename lab labels.
 * Table ranks, the notes in a sheet section's heading, and thresholds after ≥, ≤, "more than", "less than", or "with" are layout or policy rather than data, and a chart's axes stay readable, so of its SVG text only the values and notes beside marks are blurred.
 */
function mask(labLabels: Record<string, string>) {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const values: StaticRange[] = [];
  for (let node = walker.nextNode(); node != null; node = walker.nextNode()) {
    const content = node.textContent ?? "";
    const label = labLabels[content.trim()];
    const parent = node.parentElement!;
    const before = document.createRange();
    before.setStart(parent, 0);
    before.setEnd(node, 0);
    if (label != null) {
      node.textContent = label;
    } else if (
      parent.closest("svg text, td.rank, h3 small") == null &&
      !/(?:[≥≤]|more than|less than|with)\s*$/i.test(before.toString())
    ) {
      // A readout and an annotation in a plot set their values among words: a date, "Nov 9, 2026", or a number with its sign and unit, "+2.1" or "1.6×". Elsewhere a value is a date with its time, "Dec 23, 2026, 18:31", or a whole text that has a digit, opens with no letter, and holds no word: "$0.5–$1", but not "E2E" or "sudo L7".
      const value =
        parent.closest('[class*="__readout"], [class*="__annotation"]') == null
          ? /\p{L}{3} \d{1,2}, \d{4}(?:, \d{2}:\d{2})?|^(?!\s*\p{L})(?!.*\p{L}{2}).*\d.*$/gsu
          : /\p{L}{3} \d{1,2}, \d{4}|[+−-]?\d[\d.,]*[×%]?/gu;
      for (const match of content.matchAll(value)) {
        values.push(
          new StaticRange({
            startContainer: node,
            startOffset: match.index,
            endContainer: node,
            endOffset: match.index + match[0].length,
          }),
        );
      }
    }
  }
  CSS.highlights.set("readme-mask", new Highlight(...values));

  // The highlight's blur is a text shadow, which SVG text does not paint, and a filter takes a whole text element, so a note's number moves to its own: "Model F 195.3" → "Model F " and "195.3".
  const notes = document.querySelectorAll<SVGTextElement>(
    'svg text:is([class*="__plotNote"], [class*="__plotValue"], [class*="__score"], [class*="__podiumScore"])',
  );
  for (const note of Array.from(notes)) {
    const text = note.textContent ?? "";
    const number = /\d.*$/.exec(text);
    // A row labelled by its place, "1st", is layout.
    if (number == null || /^\d(?:st|nd|rd)$/.test(text)) continue;
    let value = note;
    if (number.index > 0) {
      value = note.cloneNode() as SVGTextElement;
      value.textContent = number[0];
      value.setAttribute("x", String(note.getStartPositionOfChar(number.index).x));
      value.setAttribute("text-anchor", "start");
      const left = note.getStartPositionOfChar(0).x;
      note.after(value);
      note.textContent = text.slice(0, number.index);
      note.setAttribute("x", String(left));
      note.setAttribute("text-anchor", "start");
    }
    value.style.filter = "blur(0.3em)";
  }
}
