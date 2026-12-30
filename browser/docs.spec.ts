// The small apps on the pages of docs/. People copy them, so they do what the page says, and don't only compile.
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { expect, type Page, type Route, test } from "playwright/test";
import { appOn } from "../scripts/examples";

const APP = "http://app.test";
/** Every address answers with this, as docs/pages.md says. */
const HTML = `<!doctype html><html lang="en"><meta charset="utf-8" />
<div id="app" style="position: fixed; inset: 0"></div>
<script type="module" src="/main.js"></script></html>`;
/** What the page leaves out, because it stands on another one. */
const run = (what: string): string => `
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
play(document.getElementById("app") as HTMLElement, ${what}, { skin: bones });`;

/** Makes an app of what stands on this page, and opens it. */
async function open(page: Page, name: string, more = ""): Promise<void> {
  const app = appOn(readFileSync(`docs/${name}.md`, "utf8"));
  const { outputFiles } = await build({
    ...{ bundle: true, format: "esm", target: "es2022", write: false },
    stdin: { contents: `${app?.main}${more}`, resolveDir: process.cwd(), loader: "ts" },
    plugins: [
      {
        name: "the drawing on that page",
        setup: ({ onResolve, onLoad }) => {
          onResolve({ filter: /^\.\/drawing$/ }, () => ({ path: "drawing", namespace: "page" }));
          onLoad({ filter: /./, namespace: "page" }, () => ({
            ...{ contents: app?.drawing ?? "", resolveDir: process.cwd(), loader: "ts" },
          }));
        },
      },
    ],
  });
  const script = { contentType: "text/javascript", body: outputFiles[0]?.text ?? "" };
  await page.route(`${APP}/**`, (route) =>
    route.fulfill(
      route.request().url() === `${APP}/main.js`
        ? script
        : { contentType: "text/html", body: HTML },
    ),
  );
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
}

test("several pages: each has its address and its tab, and whoever goes back is where they were", async ({
  page,
}) => {
  await open(page, "pages");
  await page.route(`${APP}/api/me`, (route) => route.fulfill({ body: "Ada" }));
  await page.goto(APP);
  await expect(page).toHaveTitle("Dishes");
  const tab = page.getByRole("link", { name: "Dishes" });
  await expect(tab).toHaveAttribute("aria-current", "page");
  const pancakes = page.getByRole("link", { name: "Pancakes" });
  await pancakes.press("Enter");
  await expect(page).toHaveURL(`${APP}/dish/2`);
  await expect(page).toHaveTitle("Pancakes");
  await expect(page.getByRole("heading", { name: "Pancakes" })).toBeFocused();
  await expect(tab).not.toHaveAttribute("aria-current");
  await page.reload();
  await expect(page.getByText("Stir it, fry it, and turn it once.")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveTitle("Dishes");
  await expect(pancakes).toBeFocused();
  await page.goto(`${APP}/dish/3`);
  await expect(page).toHaveTitle("Not found");
  await page.getByRole("link", { name: "Our week" }).click();
  await expect(page.getByRole("heading", { name: "Week 1" })).toBeFocused();
  await page.getByRole("button", { name: "The week after" }).click();
  await expect(page).toHaveURL(`${APP}/week?at=2`);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Week 1" })).toBeVisible();
  await expect(page).toHaveURL(`${APP}/week`);
});

test("several pages: whoever isn't signed in reads that in the place of a page", async ({
  page,
}) => {
  await open(page, "pages");
  await page.route(`${APP}/api/me`, (route) => route.fulfill({ status: 401 }));
  await page.goto(`${APP}/week`);
  await expect(page.getByRole("heading", { name: "Sign in to see your week" })).toBeVisible();
  await expect(page).toHaveTitle("Sign in");
  await expect(page).toHaveURL(`${APP}/week`);
});

test("data from a server: it's on its way, it can't come, and then it's there after all", async ({
  page,
}) => {
  await open(page, "data", run("dinner"));
  const asked: Route[] = [];
  await page.route(`${APP}/api/dishes`, (route) => void asked.push(route));
  const answer = async (...how: Parameters<Route["fulfill"]>): Promise<void> => {
    await expect.poll(() => asked.length).toBe(1);
    await asked.pop()?.fulfill(...how);
  };
  await page.goto(APP);
  const wait = page.getByText("One moment, please.");
  await expect(wait).toBeVisible();
  await answer({ status: 500 });
  await expect(page.getByText("The dishes couldn't come.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(wait).toBeVisible();
  await answer({ json: [{ id: 1, name: "Soup" }] });
  await expect(page.getByRole("listitem")).toHaveText("Soup");
  await page.reload();
  await answer({ json: [] });
  await expect(page.getByText("Nobody has an idea yet.")).toBeVisible();
});

test.describe("several languages", () => {
  test.use({ locale: "de-DE" });
  test("somebody hears and sees all words in their own", async ({ page }) => {
    const hands = "{ vote: () => undefined, onType: () => undefined }";
    await open(page, "languages", run(`dinner([{ id: 1, name: "Suppe" }], "", ${hands})`));
    await page.goto(APP);
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await expect(page.getByRole("heading", { name: "Was essen wir heute?" })).toBeVisible();
    const list = page.getByRole("list", { name: "Gerichte" });
    await expect(list.getByRole("button", { name: "Ich auch" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Etwas anderes?" })).toBeVisible();
  });
});
