import { basename } from "node:path";
import { build } from "esbuild";
import { expect, type Page, type Route, test } from "playwright/test";
import type { FollowupsWindow } from "./pages-followups-app";
import { nothingFor } from "./waits";

const APP = "http://app.test";
const CREDENTIALED = "http://ada:secret@app.test";
const ROUTE = /^http:\/\/(?:[^/]+@)?app\.test\//;
const POLICY = { "content-security-policy": "script-src 'self'; connect-src 'self'" };
const HTML = `<!doctype html><html lang="en"><meta charset="utf-8" /><title>One moment</title><link rel="canonical" href="/" />
<style>body{margin:0}</style><div id="app" style="position:fixed;inset:0">One moment</div>`;

let files: Promise<ReadonlyMap<string, string>> | undefined;
async function splitApp(): Promise<ReadonlyMap<string, string>> {
  const { outputFiles } = await build({
    ...{ bundle: true, splitting: true, format: "esm", target: "es2022", write: false },
    ...{ entryPoints: ["browser/pages-followups-app.ts"], outdir: "followups" },
  });
  return new Map(outputFiles.map(({ path, text }) => [basename(path), text]));
}

type Action = "gone" | "broken" | "hang" | undefined;

class Rig {
  readonly page: Page;
  readonly mistakes: string[] = [];
  readonly asked: string[] = [];
  loads = 0;
  version = 1;
  onPath: (path: string) => Action = () => undefined;
  private readonly release: (() => void)[] = [];

  constructor(page: Page) {
    this.page = page;
    page.on("request", (request) => {
      this.loads += Number(request.isNavigationRequest());
    });
    page.on("pageerror", ({ message }) => this.mistakes.push(message));
  }

  async serve(): Promise<void> {
    files ??= splitApp();
    const all = await files;
    await this.page.context().route(ROUTE, async (route) => {
      const { pathname } = new URL(route.request().url());
      this.asked.push(pathname);
      const action = this.onPath(pathname);
      if (action === "hang") {
        await new Promise<void>((resolve) => {
          this.release.push(resolve);
        });
        await route.abort("failed").catch(() => undefined);
        return;
      }
      await this.answer(route, pathname, all, action).catch(() => undefined);
    });
  }

  private answer(
    route: Route,
    path: string,
    all: ReadonlyMap<string, string>,
    action: Action,
  ): Promise<void> {
    const own = `/v${this.version}/`;
    const html = `${HTML}<script type="module" src="${own}pages-followups-app.js"></script></html>`;
    const isFile = path.startsWith("/v");
    if (action === "broken") {
      return route.fulfill({ status: 503, body: "Unavailable" });
    }
    if (action === "gone" || (isFile && !path.startsWith(own))) {
      return route.fulfill({ status: 404, body: "Not found" });
    }
    if (isFile) {
      return route.fulfill({
        contentType: "text/javascript",
        body: all.get(basename(path)) ?? "",
      });
    }
    return route.fulfill({ contentType: "text/html", headers: POLICY, body: html });
  }

  close(): void {
    for (const done of this.release.splice(0)) {
      done();
    }
  }

  relativeUrl(): string {
    const { pathname, search, hash } = new URL(this.page.url());
    return pathname + search + hash;
  }

  async setShared(change: { failHome?: boolean; failWeek?: boolean }): Promise<void> {
    await this.page.evaluate((patch) => {
      (window as unknown as FollowupsWindow).app.set(() => patch);
    }, change);
  }
}

const scaleTimers = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const wait = window.setTimeout.bind(window);
    window.setTimeout = ((then: (...a: unknown[]) => void, time = 0, ...args: unknown[]) =>
      wait(then, time < 2000 ? time : time / 40, ...args)) as typeof window.setTimeout;
  });
};

test.use({ viewport: { width: 900, height: 600 } });

test("restores the active history entry and address when Back, Forward, or app.back() lands on a throwing page", async ({
  page,
}) => {
  const rig = new Rig(page);
  await rig.serve();
  try {
    await page.goto(`${APP}/`);
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    rig.loads = 0;

    await page.getByRole("link", { name: "Week", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Week 1", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/week");

    // Make `/` throw in `show`, type a debounced search edit, then immediately press Back.
    await rig.setShared({ failHome: true });
    await page.getByRole("textbox", { name: "Note", exact: true }).fill("tea");
    await page.goBack();

    await expect.poll(() => rig.mistakes.join("\n")).toContain("Home cannot show now");
    await expect(page.getByRole("heading", { name: "Week 1", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/week?note=tea");
    expect(rig.loads).toBe(0);

    // Step forward on `/week`, then use `app.back()` onto throwing `/`.
    await page.getByRole("button", { name: "Next week", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Week 2", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/week?note=tea&at=2");

    rig.mistakes.length = 0;
    await page.evaluate(() => console.info("next error"));
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect.poll(() => rig.mistakes.join("\n")).toContain("Home cannot show now");
    await expect(page.getByRole("heading", { name: "Week 2", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/week?note=tea&at=2");
    expect(rig.loads).toBe(0);

    // Once `/` stops throwing, `app.back()` opens it cleanly.
    await rig.setShared({ failHome: false });
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/");
    expect(rig.loads).toBe(0);

    // Make `/week` throw and press Forward: `/` stays visible and URL restores to `/`.
    rig.mistakes.length = 0;
    await rig.setShared({ failWeek: true });
    await page.evaluate(() => console.info("forward error"));
    await page.goForward();
    await expect.poll(() => rig.mistakes.join("\n")).toContain("Week cannot show now");
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/");
    expect(rig.loads).toBe(0);

    // Clear the error and press Forward again: `/week` opens cleanly.
    await rig.setShared({ failWeek: false });
    await page.goForward();
    await expect(page.getByRole("heading", { name: "Week 1", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/week?note=tea");
    expect(rig.loads).toBe(0);
  } finally {
    rig.close();
  }
});

test("keeps client navigation and deploy recovery working on credentialed URLs and double-slash paths", async ({
  page,
}) => {
  const rig = new Rig(page);
  await rig.serve();
  try {
    await page.goto(`${CREDENTIALED}/`);
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    rig.loads = 0;

    // Link, step, debounced set, hash, Back, Forward, and replace all run client-side.
    await page.getByRole("link", { name: "Week", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Week 1", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/week");

    await page.getByRole("button", { name: "Next week", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Week 2", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/week?at=2");

    await page.getByRole("textbox", { name: "Note", exact: true }).fill("mint");
    await expect.poll(() => rig.relativeUrl()).toBe("/week?at=2&note=mint");

    await page.getByRole("link", { name: "Section", exact: true }).click();
    await expect.poll(() => rig.relativeUrl()).toBe("/week?at=2&note=mint#section");

    await page.goBack();
    await expect.poll(() => rig.relativeUrl()).toBe("/week?at=2&note=mint");
    await page.goForward();
    await expect.poll(() => rig.relativeUrl()).toBe("/week?at=2&note=mint#section");

    await page.evaluate(() => {
      (window as unknown as FollowupsWindow).app.replace("/");
    });
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/");
    expect(rig.loads).toBe(0);

    // Deploy removes old chunks: navigating to `/late` recovers via one full document load.
    rig.version = 2;
    await page.getByRole("link", { name: "Late", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Late page", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/late");
    expect(rig.loads).toBe(1);
    expect(rig.mistakes).toEqual([]);

    // Opening a credentialed double-slash path does not throw SecurityError.
    await page.goto(`${CREDENTIALED}//x/elsewhere.test`);
    await expect(page.getByRole("heading", { name: "Not found", exact: true })).toBeVisible();
    rig.loads = 0;
    await page.getByRole("link", { name: "Week", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Week 1", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/week");
    expect(rig.loads).toBe(0);
    expect(rig.mistakes).toEqual([]);
  } finally {
    rig.close();
  }
});

test("times out a hung page script after PATIENCE and recovers via load", async ({ page }) => {
  const rig = new Rig(page);
  await scaleTimers(page);
  await rig.serve();
  try {
    await page.goto(`${APP}/`);
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    rig.loads = 0;

    // Hold both the v1 chunk and the `/late` document probe until we verify `/` stays interactive.
    let allowLate = false;
    rig.onPath = (path) => {
      if (path.startsWith("/v1/pages-followups-late")) {
        return "hang";
      }
      if (!allowLate && path === "/late") {
        return "broken";
      }
      return undefined;
    };
    rig.version = 2;
    await page.getByRole("link", { name: "Late", exact: true }).click();
    await page.getByRole("textbox", { name: "Find", exact: true }).fill("soup");
    await expect(page.getByRole("textbox", { name: "Find", exact: true })).toHaveValue("soup");
    allowLate = true;
    await expect(page.getByRole("heading", { name: "Late page", exact: true })).toBeVisible();
    await expect.poll(() => rig.relativeUrl()).toBe("/late");
    expect(rig.loads).toBe(1);
    expect(rig.mistakes).toEqual([]);
  } finally {
    rig.close();
  }
});

test("cancels hung page script recovery if the user navigates elsewhere before PATIENCE", async ({
  page,
}) => {
  const rig = new Rig(page);
  // Capture PATIENCE (8000ms) timers so we can fire them deterministically after navigating away.
  await page.addInitScript(() => {
    const wait = window.setTimeout.bind(window);
    const pending: (() => void)[] = [];
    (window as unknown as { flushPatience: () => void }).flushPatience = () => {
      for (const run of pending.splice(0)) {
        run();
      }
    };
    window.setTimeout = ((then: (...a: unknown[]) => void, time = 0, ...args: unknown[]) => {
      if (time === 8000) {
        pending.push(() => then(...args));
        return 0;
      }
      return wait(then, time, ...args);
    }) as typeof window.setTimeout;
  });
  await rig.serve();
  try {
    rig.onPath = (path) => (path.includes("pages-followups-late") ? "hang" : undefined);
    await page.goto(`${APP}/`);
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    rig.loads = 0;

    await page.getByRole("link", { name: "Late", exact: true }).click();
    await expect
      .poll(() => rig.asked.filter((p) => p.includes("pages-followups-late")).length)
      .toBeGreaterThan(0);
    await page.getByRole("link", { name: "Week", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Week 1", exact: true })).toBeVisible();

    await page.evaluate(() => {
      (window as unknown as { flushPatience: () => void }).flushPatience();
    });
    await nothingFor(page, 400);
    await expect(page.getByRole("heading", { name: "Week 1", exact: true })).toBeVisible();
    expect(rig.loads).toBe(0);
    expect(rig.mistakes).toEqual([]);
  } finally {
    rig.close();
  }
});

test("stops after five retries when the initial page script hangs forever", async ({ page }) => {
  const rig = new Rig(page);
  await scaleTimers(page);
  await rig.serve();
  try {
    rig.onPath = (path) => (path.includes("pages-followups-late") ? "hang" : undefined);
    await page.goto(`${APP}/late`, { waitUntil: "domcontentloaded" });
    await expect
      .poll(() => rig.mistakes.join("\n"))
      .toMatch(/Importing a module script timed out/i);
    await nothingFor(page, 600);
    expect([rig.loads, rig.mistakes.length]).toEqual([6, 1]);
    await expect(page.getByText("One moment")).toBeVisible();
  } finally {
    rig.close();
  }
});

test("app.reload() waits past PATIENCE while the server is down without starting duplicate reloads", async ({
  page,
}) => {
  const rig = new Rig(page);
  await scaleTimers(page);
  await rig.serve();
  try {
    await page.goto(`${APP}/`);
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    rig.loads = 0;

    // Keep the server returning 503 well past scaled PATIENCE (8000 / 40 = 200ms).
    rig.onPath = (path) => (path === "/" ? "broken" : undefined);
    const probesBefore = rig.asked.filter((p) => p === "/").length;
    await page.evaluate(() => {
      (window as unknown as FollowupsWindow).app.reload();
    });
    // Wait until at least 5 retries have polled `/` (well past scaled PATIENCE).
    await expect
      .poll(() => rig.asked.filter((p) => p === "/").length - probesBefore)
      .toBeGreaterThanOrEqual(5);
    expect(rig.loads).toBe(0);

    // Server recovers: exactly one full document reload should occur.
    const reloaded = page.waitForEvent("load");
    rig.onPath = () => undefined;
    await reloaded;
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    await nothingFor(page, 400);
    expect(rig.loads).toBe(1);
    expect(rig.mistakes).toEqual([]);
  } finally {
    rig.close();
  }
});
