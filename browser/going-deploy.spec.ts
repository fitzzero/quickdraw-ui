// A new version of an app on a host for plain files. Such a host lets a browser keep each file for some minutes, and the app's own
// script has no version in its name, as in docs/pages.md. A browser keeps nothing of what a test answers by itself, so here there is a
// real server.
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { basename } from "node:path";
import { build } from "esbuild";
import { expect, type Page, test } from "playwright/test";

const HTML = `<!doctype html><html lang="en"><meta charset="utf-8" /><title>One moment</title>
<style>body{margin:0}</style><div id="app" style="position:fixed;inset:0">One moment</div><script type="module" src="/main.js"></script></html>`;
/** The files of a version, and each one says which. So another version has other names, but for the first script. */
async function filesOf(version: number): Promise<ReadonlyMap<string, string>> {
  const { outputFiles } = await build({
    ...{ bundle: true, splitting: true, format: "esm", target: "es2022", write: false },
    ...{ entryPoints: { main: "browser/going-app.ts" }, outdir: "going" },
    banner: { js: `window.version = ${version};` },
  });
  return new Map(outputFiles.map(({ path, text }) => [`/${basename(path)}`, text]));
}
let versions: Promise<readonly ReadonlyMap<string, string>[]> | undefined;

let server: Server;
let files: ReadonlyMap<string, string>;
let site: string;
let loads: number;
const deploy = async (version: 1 | 2): Promise<void> => {
  versions ??= Promise.all([filesOf(1), filesOf(2)]);
  files = (await versions)[version - 1] ?? new Map();
};
const isNew = (page: Page): Promise<boolean> =>
  page.evaluate(() => (window as unknown as { version: number }).version === 2);

test.beforeEach(async ({ page }) => {
  server = createServer(({ url = "" }, answer) => {
    const [path = ""] = url.split("?");
    const file = files.get(path);
    const isPage = !path.includes(".");
    const type = isPage ? "text/html" : "text/javascript";
    answer.writeHead(file || isPage ? 200 : 404, {
      ...{ "content-type": type, "cache-control": "max-age=600" },
    });
    answer.end(isPage ? HTML : file);
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await deploy(1);
  await page.goto(`${site}/`);
  await page.getByRole("heading", { name: "What do we eat tonight?" }).waitFor();
  expect(await isNew(page)).toBe(false);
  await deploy(2);
  loads = 0;
  page.on("request", (request) => {
    loads += Number(request.isNavigationRequest());
  });
});
test.afterEach(() => {
  server.close();
  server.closeAllConnections();
});

test("whoever has kept the old script gets the new one with the next page, and that's loaded once", async ({
  page,
}) => {
  await page.getByRole("link", { name: "Our week" }).click();
  await page.getByRole("heading", { name: "Week 1" }).waitFor();
  expect([loads, await isNew(page)]).toEqual([1, true]);
});
test("and so does whoever comes back to such a page with the old script", async ({ page }) => {
  await page.goto(`${site}/week`);
  await page.getByRole("heading", { name: "Week 1" }).waitFor();
  expect(await isNew(page)).toBe(true);
  expect(loads).toBeLessThanOrEqual(2);
});
