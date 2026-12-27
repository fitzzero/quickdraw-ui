// The lab, used like a person uses it.
import { expect, type Locator, type Page, test } from "playwright/test";
import { expectSame } from "./pictures";

/** Large enough for every page in its own size. */
const DESK = { width: 1700, height: 1100 };
// Otherwise one page fades into the next, and a picture shows a bit of both.
test.use({ contextOptions: { reducedMotion: "reduce" } });

/** The page in the middle. All others can't be reached. */
const middle = (page: Page): Locator => page.locator(".slide:not([inert])");
const press = async (within: Page | Locator, name: string): Promise<void> => {
  await within.getByRole("button", { name, exact: true }).first().click();
};
const says = async (page: Page, name: string): Promise<void> => {
  await expect(page.locator("#name")).toHaveText(name);
  // And it stands still.
  await expect
    .poll(() => page.locator("#stage").evaluate((stage) => stage.scrollLeft % stage.clientWidth))
    .toBe(0);
};

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(DESK);
  await page.goto("/?still");
  await says(page, "Chats");
});

test("arrow keys flip through the pages, and quick presses add up", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.keyboard.press("ArrowRight");
  await says(page, "Chats page");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await says(page, "Chat phone");
  await page.keyboard.press("ArrowLeft");
  await says(page, "Chat page");
  await page.reload();
  await says(page, "Chat page");
});

test("there is a way to a board that one can draw on", async ({ page }) => {
  await page.getByRole("link", { name: "A board to draw on" }).click();
  await expect(page.getByText("Choose the page, and pull one here.")).toBeVisible();
});

test("where there is code, the page works, whoever draws it", async ({ page }) => {
  const dialog = middle(page).getByRole("dialog", { name: "Ask" });
  const first = middle(page).getByRole("listitem").first();
  await press(middle(page), "New");
  await page.keyboard.type("Team lunch");
  await press(middle(page), "Create");
  await expect(first).toHaveText("Team lunch");
  // Its state goes on with another look, with the browser as its painter, and after a look at another page.
  await press(page, "Names");
  await press(page, "browser");
  await press(middle(page), "New");
  await page.keyboard.type("Bakery");
  await page.keyboard.press("Enter");
  await expect(first).toHaveText("Bakery");
  await press(page, "engine");
  await page.keyboard.press("ArrowRight");
  await says(page, "Chats page");
  await page.keyboard.press("ArrowLeft");
  await says(page, "Chats");
  await expect(first).toHaveText("Bakery");
  await press(middle(page), "New");
  // The first Escape is for the dialog. It has the focus, and the lab leaves it alone.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("everywhere else, a press follows the arrow of the drawing", async ({ page }) => {
  const dialog = middle(page).getByRole("dialog", { name: "Ask" });
  await press(page, "example");
  await press(middle(page), "New");
  await expect(dialog).toBeVisible();
  await press(middle(page), "Create");
  await expect(dialog).toBeHidden();
  await press(middle(page), "New");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await press(page, "Chats page, One chat");
  await says(page, "Chats page");
  await press(middle(page), "New chat");
  await says(page, "Chat page");
});

test("the engine draws the page in the middle, and a switch gives it to the browser", async ({
  page,
}, info) => {
  const canvas = middle(page).locator("canvas");
  const picture = (): Promise<Buffer> => middle(page).locator(".frame").screenshot();
  await press(page, "example");
  for (const name of ["Chats", "Chats page"]) {
    await says(page, name);
    await expect(canvas).toBeVisible();
    // With something on top, as it is after a press. It has the focus then, and gives it to the lab.
    await press(middle(page), name === "Chats" ? "New" : "User");
    await press(page, "engine");
    const engine = await picture();
    await press(page, "browser");
    await expect(canvas).toBeHidden();
    await expectSame(page, info, { html: await picture(), engine });
    await press(page, "engine");
    await expect(canvas).toBeVisible();
    await page.keyboard.press("ArrowRight");
  }
});

test("a page that goes before the engine is ready keeps its colors", async ({ page }) => {
  // As on a phone that takes its time for the first program. Not every browser here can say so.
  await page.addInitScript(() => {
    const { prototype } = WebGL2RenderingContext;
    const { getExtension, getProgramParameter } = prototype;
    prototype.getExtension = function extension(this: unknown, name: string): unknown {
      const isAsked = name === "KHR_parallel_shader_compile";
      return isAsked ? {} : Reflect.apply(getExtension, this, [name]);
    } as typeof getExtension;
    prototype.getProgramParameter = function parameter(program, name): unknown {
      const isReady = document.documentElement.hasAttribute("data-ready");
      return name === 0x91b1 ? isReady : Reflect.apply(getProgramParameter, this, [program, name]);
    };
  });
  await page.reload();
  await says(page, "Chats");
  const canvas = middle(page).locator("canvas");
  await expect(canvas).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await says(page, "Chats page");
  await expect(canvas).toHaveCount(1);
  await page.evaluate(() => document.documentElement.setAttribute("data-ready", ""));
  await expect(canvas).toBeVisible();
  const color = await page
    .locator(".slide")
    .first()
    .getByText("New", { exact: true })
    .evaluate((words) => getComputedStyle(words).color);
  expect(color).not.toBe("rgba(0, 0, 0, 0)");
});

test("light, dark, and with names or without, whoever draws", async ({ page }, info) => {
  const canvas = middle(page).locator("canvas");
  const picture = (): Promise<Buffer> => middle(page).locator(".frame").screenshot();
  const seen: Buffer[] = [];
  await press(page, "example");
  for (const change of ["Names", "Dark", "Names"]) {
    await press(page, change);
    await expect(canvas).toBeVisible();
    const engine = await picture();
    await press(page, "browser");
    await expect(canvas).toBeHidden();
    const html = await picture();
    await expectSame(page, info, { html, engine });
    expect(seen.some((before) => before.equals(html))).toBe(false);
    seen.push(html);
    await press(page, "engine");
  }
});

test("a page that is shown smaller than it is stays the same, too", async ({ page }, info) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  await press(page, "example");
  for (const name of ["Chats", "Chats page"]) {
    await says(page, name);
    const canvas = middle(page).locator("canvas");
    await expect(canvas).toBeVisible();
    const engine = await middle(page).locator(".frame").screenshot();
    await press(page, "browser");
    await expect(canvas).toBeHidden();
    const html = await middle(page).locator(".frame").screenshot();
    // The browser lets lines and letters stand between two pixels then, so they are paler.
    await expectSame(page, info, { html, engine }, { reach: 2, close: 140 });
    await press(page, "engine");
    await page.keyboard.press("ArrowRight");
  }
});

test("in a subfolder, the lab and the garden still load their faces and logo", async ({ page }) => {
  await page.route("**/experimental/lab/**", async (route) => {
    const url = new URL(route.request().url());
    url.pathname = url.pathname.replace(/^\/experimental\/lab/, "") || "/";
    const response = await route.fetch({ url: url.toString() });
    await route.fulfill({ response });
  });
  await page.goto("/experimental/lab/index.html");
  await says(page, "Chats");
  await expect
    .poll(() => middle(page).locator('[data-picture="there"]').count())
    .toBeGreaterThan(0);

  await page.goto("/experimental/lab/chats/index.html?every=0&faces");
  await expect.poll(() => page.locator('[data-picture="there"]').count()).toBeGreaterThan(0);

  await page.goto("/experimental/lab/garden/index.html");
  await expect(page.locator('[data-picture="there"]')).toHaveCount(1);
});
