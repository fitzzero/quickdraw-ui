// Board text drawn from single-letter pictures matches whole-line `Pictures` across all seven
// scripts + emoji, matches browser HTML for Latin and Chinese, and zooms cleanly without HTML.
import { expect, type Page, test } from "playwright/test";
import type { BoardStats } from "#web/letters/painter";
import type { Harness } from "../demo/letters/main";
import { expectSame, offInked } from "./pictures";

declare global {
  interface Window {
    __letters?: Harness;
  }
}

for (const mode of ["light", "dark"] as const) {
  test(`board letters match whole-line pictures across seven scripts: ${mode}`, async ({
    page,
    browserName,
  }, info) => {
    const view = { width: 380, height: 320 };
    const suffix = mode === "light" ? "&light" : "";
    await page.setViewportSize(view);
    await page.emulateMedia({ colorScheme: mode });

    await page.goto(`/letters/index.html?quiet&page=sheet&noemoji&z=1${suffix}`);
    await page.waitForFunction(() => (window.__letters?.state.readyAt ?? 0) > 0);
    expect(await page.evaluate(() => document.head.querySelectorAll("div[hidden]").length)).toBe(1);
    expect(await page.evaluate(() => document.head.querySelectorAll("canvas").length)).toBe(0);
    const engineText = await page.screenshot();

    await page.goto(`/letters/index.html?quiet&page=sheet&noemoji&z=1&pictures${suffix}`);
    await page.waitForFunction(() => (window.__letters?.state.readyAt ?? 0) > 0);
    const picturesText = await page.screenshot();

    await expectSame(
      page,
      info,
      { html: picturesText, engine: engineText },
      { reach: 1, close: 96, allow: 0.0001 },
    );

    await page.goto(`/letters/index.html?quiet&page=sheet&z=1${suffix}`);
    await page.waitForFunction(() => (window.__letters?.state.readyAt ?? 0) > 0);
    const engine = await page.screenshot();

    await page.goto(`/letters/index.html?quiet&page=sheet&z=1&pictures${suffix}`);
    await page.waitForFunction(() => (window.__letters?.state.readyAt ?? 0) > 0);
    const pictures = await page.screenshot();

    await page.goto(`/letters/index.html?quiet&page=sheet&z=1&bare${suffix}`);
    await page.waitForFunction(() => (window.__letters?.state.readyAt ?? 0) > 0);
    const bare = await page.screenshot();

    const diff = await offInked(page, { html: pictures, bare, engine });
    expect(diff.browserColorful).toBeGreaterThan(0);
    expect(diff.colorful).toBeGreaterThanOrEqual(diff.browserColorful * 0.8);
    if (browserName === "chromium") {
      expect(diff.share).toBeLessThanOrEqual(0.015);
    }
  });

  test(`board letters match the browser for Latin and Chinese: ${mode}`, async ({
    page,
    browserName,
  }, info) => {
    const view = { width: 380, height: 220 };
    const suffix = mode === "light" ? "&light" : "";
    await page.setViewportSize(view);
    await page.emulateMedia({ colorScheme: mode });

    await page.goto(`/letters/index.html?quiet&page=latin&z=1${suffix}`);
    await page.waitForFunction(() => (window.__letters?.state.readyAt ?? 0) > 0);
    const engine = await page.screenshot();

    await page.goto(`/letters/index.html?quiet&page=latin&z=1&dom${suffix}`);
    await page.waitForFunction(() => (window.__letters?.state.readyAt ?? 0) > 0);
    const html = await page.screenshot();

    await page.addStyleTag({ content: "#dom{visibility:hidden!important}" });
    const bare = await page.screenshot();

    await expectSame(page, info, { html, engine }, { reach: 1, close: 96, allow: 0.0001 });
    const diff = await offInked(page, { html, bare, engine });
    if (browserName === "chromium") {
      expect(diff.share).toBeLessThanOrEqual(0.015);
    }
  });
}

/**
 * Zooms there, one picture for each step, and says what the painter has drawn once the last one is sharp. All of
 * that is one call: before the next picture, the page still says how it was with the zoom before.
 */
const zoomTo = (
  page: Page,
  zooms: readonly number[],
): Promise<Pick<BoardStats, "blank" | "soft" | "grown">> =>
  page.evaluate(async (all) => {
    const { painter, state, setZoom, stats } = window.__letters as Harness;
    for (const zoom of all) {
      setZoom(zoom);
      await new Promise(requestAnimationFrame);
    }
    while (state.isMoving || !painter?.isSharp()) {
      await new Promise(requestAnimationFrame);
    }
    const { blank, soft, grown } = stats() as BoardStats;
    return { blank, soft, grown };
  }, zooms);

test("a board page drawn without HTML warms in idle time, zooms sharply, and draws far-out bars", async ({
  page,
}) => {
  await page.setViewportSize({ width: 420, height: 380 });
  await page.goto("/letters/index.html?quiet&page=part&z=1&bars=8");
  await page.waitForFunction(() => (window.__letters?.state.readyAt ?? 0) > 0);

  const initial = await page.evaluate(() => {
    const h = window.__letters as Harness;
    while (!(h.painter?.spare(40) ?? true)) {
      // Finish idle warming and up-front layer reservation.
    }
    return { sharp: h.painter?.isSharp() ?? false, stats: h.stats() };
  });
  expect(initial.sharp).toBe(true);
  expect(initial.stats?.boxes ?? 0).toBeGreaterThan(0);
  expect(initial.stats?.letters ?? 0).toBeGreaterThan(50);

  // Closer and closer, and then so far away that small words become bars.
  await zoomTo(page, [0.5, 1.8, 3.5, 6]);
  const far = await zoomTo(page, [0.15]);
  const grown = far.grown - (initial.stats?.grown ?? 0);
  expect({ ...far, grown }).toEqual({ blank: 0, soft: 0, grown: 0 });
});

test("on the board, nothing jumps when zooming stops, and a browser without WebGL2 hears so", async ({
  page,
}, info) => {
  const seed = {
    n: 0,
    text: [
      "Page: screen, 390 x 844",
      "  Head: 56 high, row",
      '    Title: heading "Morning ferry"',
      '    "Share": button',
      "  Photo: 200 high",
      '  Note: text "Pick up fresh bread before noon."',
      "",
    ].join("\n"),
    beside: {
      places: { Page: [120, 80] },
      notes: [{ id: "n1", says: "Check rainy-day museum hours", at: [560, 120] }],
    },
  };
  await page.setViewportSize({ width: 960, height: 640 });
  await page.addInitScript((start) => {
    localStorage.setItem("quickdraw-board", JSON.stringify(start));
  }, seed);
  await page.goto("/board/index.html");
  await page.waitForFunction(() => Boolean((window as { board?: unknown }).board));
  await page.waitForTimeout(220);

  await page.mouse.move(320, 260);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -50);
  await page.keyboard.up("Control");
  const waitTwoFrames = (): Promise<void> =>
    page.evaluate(
      () =>
        new Promise<void>((then) => {
          requestAnimationFrame(() => requestAnimationFrame(() => then()));
        }),
    );
  // Right after the wheel step (`isZooming` is still true during the 140ms rest window).
  await waitTwoFrames();
  const whileZooming = await page.screenshot({ style: ".bar, .say, .hint { visibility: hidden }" });
  // After the 140ms rest window expires and four-phase exact letters finish sharpening.
  await page.waitForTimeout(260);
  await waitTwoFrames();
  const atRest = await page.screenshot({ style: ".bar, .say, .hint { visibility: hidden }" });
  // Whole-pixel snap at rest moves edges by at most 1 screen pixel; nothing jumps.
  await expectSame(
    page,
    info,
    { html: whileZooming, engine: atRest },
    { reach: 1, close: 110, allow: 0.0005 },
  );

  // Without WebGL2, the board tells the person clearly instead of throwing.
  const noGl = await page.context().newPage();
  await noGl.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type === "webgl2") {
        return null;
      }
      return orig.apply(this, [type, ...args] as Parameters<typeof orig>);
    } as typeof orig;
  });
  await noGl.goto("/board/index.html?new");
  await expect(noGl.getByText("This browser has no WebGL2, and the board needs it.")).toBeVisible();
  await noGl.close();
});
