/** Every dashboard surface opens and closes the model sheet through the URL, so a sheet, or a comparison of two, is shareable and Back leaves it. */

import type { ModelAtlasModel } from "../../../src/model-atlas/stats/types";
import { type DashboardUrlState, modelLinkId } from "../url-state";
import { currentUrlValue, replaceDashboardUrl, updateDashboardUrl } from "../use-url-state";

export type ModelSheetModel = Pick<ModelAtlasModel, "id" | "name" | "reasoning_effort">;

/** Which URL fields name a sheet model: the opened model (`model`, `effort`) or the one pinned beside it (`compare`, `compare-effort`). */
export type ModelSheetSlot = "model" | "compare";

// When a surface last asked for a sheet, so a click that opened or switched it is never mistaken for a click elsewhere.
let lastOpenedAt = Number.NEGATIVE_INFINITY;
// A jump to the Changes section waits here until the sheet shows the model it was asked for.
let changesRequested = false;
export const MODEL_SHEET_CHANGES_REQUESTED = "model-atlas:sheet-changes";

/**
 * Open the model sheet for a displayed model: a collapsed row opens its collapsed model, and a reasoning variant opens that variant.
 * Opening adds one history entry; switching models while the sheet is open replaces it, so Back closes the sheet in one step.
 * A pinned model stays beside whichever model opens next.
 */
export function openModelSheet(model: ModelSheetModel) {
  lastOpenedAt = performance.now();
  const patch = { model: sheetKey(model), effort: model.reasoning_effort ?? null };
  if (new URL(window.location.href).searchParams.has("model")) replaceDashboardUrl(patch);
  else updateDashboardUrl(patch);
}

/** Open the sheet with its Changes section in view, as a link to a heading on a page would. */
export function openModelSheetChanges(model: ModelSheetModel) {
  changesRequested = true;
  openModelSheet(model);
  window.dispatchEvent(new Event(MODEL_SHEET_CHANGES_REQUESTED));
}

export function takeModelSheetChangesRequest(): boolean {
  const requested = changesRequested;
  changesRequested = false;
  return requested;
}

// A comparison's end: the pinned model let go, and its benchmarks' arrangement with it, so the next comparison opens as the table groups them.
const NO_COMPARISON = { compare: null, "compare-effort": null, "compare-by": "table" } as const;

/** Closing the sheet also lets go of a pinned model, so the next sheet opens alone. */
export function closeModelSheet() {
  replaceDashboardUrl({ model: null, effort: null, ...NO_COMPARISON });
}

/** Hiding the sheet, as a click elsewhere does, keeps a pinned model, so the next model opened from any surface appears beside it. */
export function dismissModelSheet() {
  replaceDashboardUrl({ model: null, effort: null });
}

/** Whether any surface opened or switched the sheet at or after `time`, an event's timestamp on the page's clock. */
export function modelSheetOpenedSince(time: number) {
  return lastOpenedAt >= time;
}

/** Switch one sheet model between its collapsed row (`null`) and a reasoning variant in place. */
export function selectModelSheetEffort(slot: ModelSheetSlot, effort: string | null) {
  replaceDashboardUrl(slot === "model" ? { effort } : { "compare-effort": effort });
}

/** Pin the open sheet's model at the effort it shows and open `partner` beside it in one step, so Back still leaves the sheet at once; the pin then stays for whichever model opens next. */
export function compareModelSheet(partner: ModelSheetModel) {
  lastOpenedAt = performance.now();
  replaceDashboardUrl({
    compare: currentUrlValue("model"),
    "compare-effort": currentUrlValue("effort"),
    model: sheetKey(partner),
    effort: partner.reasoning_effort ?? null,
  });
}

/**
 * A row's compare control, which starts a comparison without first opening the sheet.
 * With nothing kept, the open sheet's model is kept and `model` opens beside it; with no sheet open, or its own sheet, `model` itself is kept and waits for the next model opened anywhere.
 * With a model kept, `model` opens beside it, and the kept model's own control lets it go.
 */
export function chooseModelSheetComparison(model: ModelSheetModel) {
  // The control sits outside the sheet, whose click-elsewhere rule would otherwise hide a sheet this choice leaves open.
  lastOpenedAt = performance.now();
  const kept = currentUrlValue("compare");
  if (kept != null) {
    if (rowShowsModelSheet(model, kept, currentUrlValue("compare-effort"))) unpinModelSheet();
    else openModelSheet(model);
    return;
  }
  const opened = currentUrlValue("model");
  if (opened != null && !rowShowsModelSheet(model, opened, currentUrlValue("effort"))) {
    compareModelSheet(model);
    return;
  }
  replaceDashboardUrl({
    compare: sheetKey(model),
    "compare-effort": model.reasoning_effort ?? null,
  });
}

/** Exchange a comparison's two models, so the pin, and with it the model the next choice replaces, changes sides. */
export function swapModelSheetSides() {
  replaceDashboardUrl({
    model: currentUrlValue("compare"),
    effort: currentUrlValue("compare-effort"),
    compare: currentUrlValue("model"),
    "compare-effort": currentUrlValue("effort"),
  });
}

export function unpinModelSheet() {
  replaceDashboardUrl(NO_COMPARISON);
}

/** Rearrange a comparison's benchmarks in place, so Back still leaves the sheet in one step. */
export function arrangeModelSheetComparison(arrangement: DashboardUrlState["compare-by"]) {
  replaceDashboardUrl({ "compare-by": arrangement });
}

/** Whether a displayed model is the one a sheet URL names; without an effort, any variant's collapsed row matches. */
export function isModelSheetModel(model: ModelSheetModel, key: string, effort: string | null) {
  return sheetKey(model) === key && (effort == null || model.reasoning_effort === effort);
}

/** Whether a leaderboard row belongs to the open sheet: a collapsed row stands for every variant of its model, a variant row only for itself. */
export function rowShowsModelSheet(model: ModelSheetModel, key: string, effort: string | null) {
  return (
    sheetKey(model) === key && (model.reasoning_effort == null || model.reasoning_effort === effort)
  );
}

// A sheet link names its model by the model's short id, `claude-opus-5.5`, or by name for a model without an id.
function sheetKey(model: ModelSheetModel): string | null {
  return model.id == null ? model.name : modelLinkId(model.id);
}
