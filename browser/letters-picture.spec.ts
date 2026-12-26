// Board text drawn from single-letter pictures matches the browser across scripts at rest, and
// zooms cleanly without an HTML twin.
import { expect, test } from "playwright/test";
import type { Harness } from "../demo/letters/main";
import { expectSame, offInked } from "./pictures";

declare global {
  interface Window {
    __letters?: Harness;
  }
}

for (const mode of ["light", "dark"] as const) {
  test(`board letters match the browser across seven scripts: ${mode}`, async ({
    page,
    browserName,
  }, info) => {
    const view = { width: 380, height: 320 };
    const suffix = mode === "light" ? "&light" : "";
    await page.setViewportSize(view);
    await page.emulateMedia({ colorScheme: mode });

    await page.goto(`/letters/index.html?quiet&page=sheet&z=1${suffix}`);
    await page.waitForFunction(() => (window.__letters?.state.readyAt ?? 0) > 0);
    expect(await page.evaluate(() => document.head.querySelectorAll("div[hidden]").length)).toBe(1);
    expect(await page.evaluate(() => document.head.querySelectorAll("canvas").length)).toBe(0);
    const engine = await page.screenshot();

    await page.goto(`/letters/index.html?quiet&page=sheet&z=1&dom${suffix}`);
    await page.waitForFunction(() => (window.__letters?.state.readyAt ?? 0) > 0);
    const html = await page.screenshot();

    await page.addStyleTag({ content: "#dom{visibility:hidden!important}" });
    const bare = await page.screenshot();

    await expectSame(page, info, { html, engine }, { reach: 1, close: 96 });
    const diff = await offInked(page, { html, bare, engine });
    expect(diff.browserColorful).toBeGreaterThan(0);
    expect(diff.colorful).toBeGreaterThanOrEqual(diff.browserColorful * 0.8);
    if (browserName === "chromium") {
      expect(diff.share).toBeLessThanOrEqual(0.015);
    }
  });
}

test("a board page drawn without HTML warms in idle time, zooms sharply, and draws far-out bars", async ({
  page,
}) => {
  await page.setViewportSize({ width: 420, height: 380 });
  await page.goto("/letters/index.html?quiet&page=part&z=1");
  await page.waitForFunction(() => (window.__letters?.state.readyAt ?? 0) > 0);

  const initial = await page.evaluate(() => {
    const h = window.__letters as Harness;
    let warmed = false;
    for (let step = 0; step < 200 && !warmed; step++) {
      warmed = h.painter?.spare(40) ?? true;
    }
    return { warmed, sharp: h.painter?.isSharp() ?? false, stats: h.stats() };
  });
  expect(initial.warmed).toBe(true);
  expect(initial.sharp).toBe(true);
  expect(initial.stats?.boxes ?? 0).toBeGreaterThan(0);
  expect(initial.stats?.letters ?? 0).toBeGreaterThan(50);

  const afterZoom = await page.evaluate(async () => {
    const h = window.__letters as Harness;
    const p = h.painter;
    if (!p) {
      throw new Error("missing painter");
    }
    const grownBefore = h.stats()?.grown ?? 0;
    for (const z of [0.5, 1.8, 3.5, 6]) {
      h.setZoom(z);
      await new Promise(requestAnimationFrame);
    }
    for (let frame = 0; frame < 40 && !p.isSharp(); frame++) {
      await new Promise(requestAnimationFrame);
    }
    h.setBars(8);
    h.setZoom(0.15);
    await new Promise(requestAnimationFrame);
    for (let frame = 0; frame < 20 && !p.isSharp(); frame++) {
      await new Promise(requestAnimationFrame);
    }
    const after = h.stats();
    return {
      sharp: p.isSharp(),
      blank: after?.blank,
      soft: after?.soft,
      grownDelta: (after?.grown ?? 0) - grownBefore,
    };
  });
  expect(afterZoom).toEqual({ sharp: true, blank: 0, soft: 0, grownDelta: 0 });
});
