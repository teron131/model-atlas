/** A successful download can be a solid background if the export inherits the dashboard's wait for Horizon. */

import { expect, test } from "playwright/test";
import sharp from "sharp";

import { minimalModelAtlasModel, minimalModelAtlasPayload } from "../model-atlas-fixtures";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test("the comparison camera saves both models in a wide PNG from a phone", async ({ page }) => {
  const payload = minimalModelAtlasPayload({
    fetchedAt: 1_700_000_000,
    models: [
      { ...minimalModelAtlasModel({ id: "lab/alpha", name: "Alpha" }), logo: "/alpha.svg" },
      { ...minimalModelAtlasModel({ id: "lab/beta", name: "Beta" }), logo: "/beta.svg" },
    ],
  });
  await page.route("**/api/dashboard", (route) => route.fulfill({ json: payload }));
  await page.route("**/api/timeline?view=chart", (route) => route.fulfill({ json: [] }));
  // Distinct solid marks let us check both columns without depending on installed fonts or screenshot baselines.
  await page.route("**/{alpha,beta}.svg*", (route) => {
    const color = new URL(route.request().url()).pathname === "/alpha.svg" ? "magenta" : "lime";
    return route.fulfill({
      contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="${color}"/></svg>`,
    });
  });
  await page.goto("/?compare=alpha&model=beta");
  const camera = page.getByRole("button", { name: "Download Alpha vs Beta sheet PNG" });
  const [download] = await Promise.all([page.waitForEvent("download"), camera.click()]);
  const image = sharp(await download.path());
  expect(await image.metadata()).toMatchObject({ format: "png", width: 2880 });
  const pixels = await image.flatten().raw().toBuffer();
  expect(pixels.includes(Buffer.from([255, 0, 255])), "Alpha logo missing from PNG").toBe(true);
  expect(pixels.includes(Buffer.from([0, 255, 0])), "Beta logo missing from PNG").toBe(true);
});
