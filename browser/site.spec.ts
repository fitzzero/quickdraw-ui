// The public page, as `bun run site` makes it: every demo from a folder below another one, as GitHub serves it, on a desk
// and on a phone. Nothing in it may ask another server for anything, so what somebody draws stays in their browser.
import { execFileSync } from "node:child_process";
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { expect, type Page, test } from "playwright/test";
import { nothingFor } from "./waits";

const BELOW = "/quickdraw-ui/";
const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
};
const SIZES = {
  desk: { width: 1280, height: 800 },
  phone: { width: 390, height: 844 },
};
const PAGES = globSync("demo/**/index.html").map((path) =>
  path
    .replaceAll("\\", "/")
    .replace(/^demo\//, "")
    .replace("index.html", ""),
);
/** These have pictures only when one asks for them. */
const WITH_PICTURES = ["chats/?faces", "garden/"];

interface Kept {
  readonly text?: string;
}
/** What the board's page gives to the console. */
interface Shown {
  readonly board: { readonly where: (at: string) => unknown };
}

let [folder, origin] = ["", ""];
let server: Server;
test.beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), "site-"));
  execFileSync(process.execPath, ["scripts/site.ts", folder]);
  server = createServer(({ url = "" }, response) => {
    const { pathname } = new URL(url, "http://localhost");
    const asked = join(folder, pathname.slice(BELOW.length));
    const file = pathname.endsWith("/") ? join(asked, "index.html") : asked;
    const isThere = pathname.startsWith(BELOW) && existsSync(file) && statSync(file).isFile();
    response.writeHead(isThere ? 200 : 404, { "content-type": TYPES[extname(file)] ?? "" });
    response.end(isThere ? readFileSync(file) : "");
  });
  await new Promise<void>((then) => {
    server.listen(0, "127.0.0.1", then);
  });
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => {
  server.close();
  rmSync(folder, { recursive: true });
});

/** Everything that a page asks for, and everything that goes wrong in it, its frames included. */
function listen(page: Page): { readonly asked: string[]; readonly wrong: string[] } {
  const [asked, wrong]: [string[], string[]] = [[], []];
  page.on("pageerror", (error) => wrong.push(String(error.stack)));
  page.on("console", (said) => {
    // Safari doesn't know this word yet, and says so as if it were an error.
    if (said.type() === "error" && !said.text().includes('"interactive-widget" not recognized')) {
      wrong.push(said.text());
    }
  });
  page.on("websocket", (line) => wrong.push(`a line to ${line.url()}`));
  page.on("response", (response) => {
    if (response.status() >= 400) {
      wrong.push(`${response.status()} for ${response.url()}`);
    }
  });
  page.on("request", (request) => {
    const url = request.url();
    if (/^(data|blob):/.test(url)) {
      return;
    }
    asked.push(url);
    if (!url.startsWith(`${origin}${BELOW}`) || request.method() !== "GET") {
      wrong.push(`${request.method()} ${url}`);
    }
  });
  return { asked, wrong };
}

type Size = keyof typeof SIZES;
async function opens(page: Page, address: string, size: Size): Promise<void> {
  await page.setViewportSize(SIZES[size]);
  const { asked, wrong } = listen(page);
  await page.goto(`${origin}${BELOW}${address}`);
  // Its code has run: what it writes into the page is there. One window of two has nothing in it without the other.
  if (address !== "together/one/") {
    await expect(
      page.locator(":is(canvas, iframe, #result, figure):visible").first(),
    ).toBeVisible();
  }
  // Whatever it asks for a little later counts as well.
  await nothingFor(page, 1000);
  expect(wrong).toEqual([]);
  expect(asked.length).toBeGreaterThan(1);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide).toBeLessThanOrEqual(SIZES[size].width);
}
for (const address of PAGES) {
  test(`/${address} opens on a desk, and asks nobody else`, ({ page }) =>
    opens(page, address, "desk"));
  test(`/${address} opens on a phone, and asks nobody else`, ({ page }) =>
    opens(page, address, "phone"));
}

test("the faces and the logo are there", async ({ page }) => {
  const { wrong } = listen(page);
  for (const address of WITH_PICTURES) {
    await page.goto(`${origin}${BELOW}${address}`);
    await expect(page.locator('[data-picture="there"]').first()).toBeAttached();
  }
  expect(wrong).toEqual([]);
});

test("what somebody draws is still there the next time, and nobody else hears of it", async ({
  page,
}) => {
  await page.goto(`${origin}${BELOW}board/`);
  await expect(page.locator("canvas").first()).toBeVisible();
  const { asked, wrong } = listen(page);
  // The tool for a page, and then the page.
  await page.keyboard.press("p");
  await page.mouse.move(400, 200);
  await page.mouse.down();
  await page.mouse.move(700, 600, { steps: 5 });
  await page.mouse.up();
  /** Only the drawing. What else is kept says which run of the page has written it, and that's another one each time. */
  const kept = (): Promise<string> =>
    page.evaluate(() => {
      const { text } = JSON.parse(localStorage.getItem("quickdraw-board") ?? "{}") as Kept;
      return text ?? "";
    });
  await expect.poll(kept).toContain("Page: screen");
  await nothingFor(page, 500);
  expect([...asked, ...wrong]).toEqual([]);
  const before = await kept();
  await page.reload();
  await expect(page.locator("canvas").first()).toBeVisible();
  expect(await kept()).toBe(before);
  const there = page.evaluate(() => (window as unknown as Shown).board.where("Page") !== undefined);
  expect(await there).toBe(true);
});

test("the lab says which release it is, and loads no other demo", async ({ page }) => {
  const { asked } = listen(page);
  await page.goto(`${origin}${BELOW}`);
  const [, release = ""] = /^## \[(.+?)\]/m.exec(readFileSync("CHANGELOG.md", "utf8")) ?? [];
  await expect(page.getByRole("contentinfo")).toHaveText(`quickdraw-ui ${release}`);
  await expect(page.locator("figure").first()).toBeVisible();
  expect(asked.map((url) => url.replace(`${origin}${BELOW}`, ""))).toEqual(["", "main.js"]);
});
