// The apps of the docs, as somebody copies them into an empty folder: while they write one, and once it's finished.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "playwright/test";
import { filesOn } from "../scripts/examples";
import { NOBODY, Reader } from "./develop";
import { Copy } from "./develop-copy";
import { freeAddress, Host } from "./finished-host";

test.use({ viewport: { width: 900, height: 600 } });

const on = (page: string): Readonly<Record<string, string>> => filesOn(readFileSync(page, "utf8"));
/** Where the docs have the server. On this computer, that can be somebody else's. */
const PORT = "4000";

let copy: Copy;
let api = "";
/** What stands behind `quickdraw-ui dev` in the app's own package.json. */
let words: readonly string[] = [];
test.beforeAll(async () => {
  api = await freeAddress();
  const files = Object.entries(on("docs/develop.md")).map(
    ([name, text]) => [name, text.replace(PORT, new URL(api).port)] as const,
  );
  copy = new Copy(Object.fromEntries(files));
  const { scripts } = JSON.parse(copy.read("package.json")) as { scripts: Record<string, string> };
  expect(scripts).toEqual({
    ...{ dev: `quickdraw-ui dev ${api}`, build: "quickdraw-ui build", start: "node server.ts" },
  });
  words = [api];
  await copy.serve("server.ts", `${api}/api/dishes`);
});
test.afterAll(() => copy.end());

/** What draws the page has come as well. Whoever leaves before that hears from Firefox that a script is missing. */
const isDrawn = (page: Page): Promise<void> => expect(page.locator("canvas").first()).toBeVisible();
/** Goes to each page, and back. */
async function goAround(page: Page, site: string): Promise<void> {
  const [title, soup] = [page.getByRole("heading"), page.getByText("Cut all of it, and boil it.")];
  const press = (name: string): Promise<void> =>
    page.getByRole("link", { name, exact: true }).click();
  await page.goto(site);
  await expect(title).toHaveText("What do we eat tonight?");
  await expect(page).toHaveTitle("Dishes");
  await press("Soup");
  await expect(soup).toBeVisible();
  await expect(page).toHaveTitle("Soup");
  await expect(page).toHaveURL(`${site}/dish/1`);
  // As whoever gets this address from somebody.
  await page.reload();
  await expect(soup).toBeVisible();
  await press("About");
  await expect(title).toHaveText("We are hungry");
  await page.goBack();
  await expect(soup).toBeVisible();
  await page.goBack();
  await expect(title).toHaveText("What do we eat tonight?");
  await isDrawn(page);
}
async function goNowhere(page: Page, site: string): Promise<void> {
  expect((await page.goto(`${site}/dish/1/of/yours`))?.status()).toBe(404);
  await expect(page.getByRole("heading")).toHaveText("There is nothing here");
  await expect(page).toHaveTitle("Not found");
}

test("the app of the docs works while somebody writes it", async ({ page }) => {
  await copy.start(...words);
  const reader = new Reader(page);
  await goAround(page, copy.site);
  expect((await page.goto(`${copy.site}/dish/2`))?.status()).toBe(200);
  const pancakes = page.getByText("Stir it, fry it, and turn it once.");
  await expect(pancakes).toBeVisible();
  // One word in the drawing, and it's there at once.
  copy.save("src/drawing.ts", `link("About")`, `link("Us")`);
  await expect(reader.link("Us")).toBeVisible();
  await expect(pancakes).toBeVisible();
  // `button` isn't one of the words that this file imports.
  copy.save("src/drawing.ts", `link("Us")`, `button("Us")`);
  await expect(reader.line).toHaveText("src/drawing.ts:4: button is not defined");
  await expect(reader.link("Us")).toBeVisible();
  copy.save("src/drawing.ts", `button("Us")`, `link("We")`);
  await expect(reader.link("We")).toBeVisible();
  await expect(reader.line).toHaveCount(0);
  await expect(pancakes).toBeVisible();
  expect([reader.mistakes, reader.told]).toEqual([[], []]);
  await goNowhere(page, copy.site);
  await copy.takeBack();
  await copy.stop();
});

test("the finished files work at any host that sends the 404.html", async ({ page }) => {
  expect(await copy.build()).toMatch(/^A page needs \d+\.\d KB, and \d+\.\d KB come later\.\n$/);
  const host = new Host(join(copy.folder, "dist"), api);
  await host.start();
  const { mistakes } = new Reader(page);
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await page.goto(host.site);
  await isDrawn(page);
  // Whatever the HTML names ahead is what the script asks for. So nobody loads it twice.
  const scripts = asked.filter((path) => path.startsWith("/assets/"));
  expect([scripts.length, new Set(scripts).size]).toEqual([3, 3]);
  await goAround(page, host.site);
  await goNowhere(page, host.site);
  expect(mistakes).toEqual([]);
  host.stop();
});

test("its own server sends them as well, with the data at the same address", async ({ page }) => {
  await copy.build();
  // It reads the folder when it starts.
  await copy.serve("server.ts", `${api}/`);
  const { mistakes } = new Reader(page);
  await goAround(page, api);
  await goNowhere(page, api);
  expect(mistakes).toEqual([]);
});

test("the small app of the README works as well, with a lab beside it", async ({ page }) => {
  const { "lab.ts": lab = "", "lab.html": html = "" } = on("docs/lab.md");
  // docs/lab.md says that this is all that changes with our program.
  const beside = { "lab.ts": lab, "public/lab.html": html.replace('"lab.js"', '"../lab.js"') };
  const small = new Copy({ ...on("README.md"), ...beside });
  const reader = new Reader(page);
  const works = async (site: string): Promise<void> => {
    await page.goto(site);
    await page.getByRole("textbox").fill("Pancakes");
    await page.getByRole("textbox").press("Enter");
    await expect(page.getByText("Pancakes")).toBeVisible();
    await isDrawn(page);
    expect([reader.mistakes, reader.told]).toEqual([[], []]);
  };
  const hasLab = async (address: string): Promise<void> => {
    await page.goto(address);
    await expect(page.getByRole("link", { name: /^Dinner/ }).first()).toBeVisible();
  };
  try {
    await small.start();
    await works(small.site);
    small.save("drawing.ts", "What do we eat tonight?", "Who is hungry?");
    await expect(reader.title("Who is hungry?")).toBeVisible();
    await isDrawn(page);
    // Its code runs before the page is complete, and what goes wrong in there stays to be read.
    small.save("main.ts", "play(document", "nobody(document");
    await expect(reader.line).toHaveText(new RegExp(`^main\\.ts: ${NOBODY}$`));
    await page.waitForLoadState("load");
    await expect(reader.line).toBeVisible();
    small.save("main.ts", "nobody(document", "play(document");
    await expect(reader.title("Who is hungry?")).toBeVisible();
    await expect(reader.line).toHaveCount(0);
    reader.mistakes.length = 0;
    await isDrawn(page);
    await hasLab(`${small.site}/lab`);
    await small.build();
    const host = new Host(join(small.folder, "dist"), api);
    await host.start();
    await hasLab(`${host.site}/lab.html`);
    expect(reader.mistakes).toEqual([]);
    reader.told.length = 0;
    await works(host.site);
    await expect(reader.title("Who is hungry?")).toBeVisible();
    host.stop();
  } finally {
    await small.end();
  }
});
