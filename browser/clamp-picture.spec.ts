// Pixel and letter-cut parity for line-clamped text across device pixel ratios (1x, 2x, 3x)
// and larger letter sizes (zoom) in Chromium, Firefox, and WebKit.
import { expect, type Page, type TestInfo, test } from "playwright/test";
import type { ClampApp } from "./clamp-app";
import { expectSame, photoOf } from "./pictures";
import { runApp } from "./run-app";
import { quiet } from "./waits";

type Host = Window & { clampApp: ClampApp };

test.use({
  viewport: { width: 420, height: 820 },
  contextOptions: { reducedMotion: "reduce" },
});
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});

async function expectMatches(page: Page, info: TestInfo): Promise<void> {
  await quiet(page);
  const engine = await photoOf(page);
  await page.evaluate(() => (window as unknown as Host).clampApp.setPlain(true));
  await expect(page.locator("canvas")).toBeHidden();
  await quiet(page);
  const reach = info.project.name.endsWith("3x") ? 2 : 1;
  await expectSame(page, info, { html: await photoOf(page), engine }, { close: 120, reach });
}

test("clamped text cuts at the same letter across densities", async ({ page }, info) => {
  await runApp(page, "clamp-app.ts", [420, 820], false);
  await expectMatches(page, info);
});

test("clamped text cuts at the same letter with larger letters", async ({ page }, info) => {
  await runApp(page, "clamp-app.ts", [420, 820], false);
  await page.evaluate(() => (window as unknown as Host).clampApp.setLarger(1.25));
  await expect(page.locator("canvas")).toBeVisible();
  await expectMatches(page, info);
});
