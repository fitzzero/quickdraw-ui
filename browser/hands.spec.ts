// The HTML lies on top, see-through, and the browser does with it what browsers do. What one sees of
// that is the same, whoever draws the page.
import { expect, type Page, test } from "playwright/test";
import { drawnBy, flip, openPage } from "./pages";
import { expectSame, photoOf } from "./pictures";

const KEY = "chats/Chats";
const button = (page: Page, name: string): ReturnType<Page["locator"]> =>
  page.locator("#page").getByRole("button", { name, exact: true });
const field = (page: Page): ReturnType<Page["locator"]> =>
  page.locator("#page").getByRole("textbox", { name: "Write a message" });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPage(page, KEY);
});
/** A picture of what the engine draws, one of what the browser does, and the engine draws again. */
async function both(page: Page): Promise<{ engine: Buffer; html: Buffer }> {
  await page.evaluate(() => new Promise(requestAnimationFrame));
  const engine = await photoOf(page, { caret: "hide" });
  await flip(page);
  await drawnBy(page, "HTML");
  const html = await photoOf(page, { caret: "hide" });
  await flip(page);
  await drawnBy(page, "Engine");
  return { engine, html };
}

test("shows what somebody types, with the focus in the field and without", async ({
  page,
}, info) => {
  const empty = await both(page);
  await expectSame(page, info, empty);
  await field(page).fill("On my way");
  const typing = await both(page);
  await expectSame(page, info, typing);
  expect(typing.html.equals(empty.html)).toBe(false);
  await field(page).blur();
  const typed = await both(page);
  await expectSame(page, info, typed);
  expect(typed.html.equals(typing.html)).toBe(false);
});

test("shows a button that somebody holds down, and the ring around the focus", async ({
  page,
}, info) => {
  const before = await both(page);
  await button(page, "New").focus();
  const ringed = await both(page);
  await expectSame(page, info, ringed);
  expect(ringed.engine.equals(before.engine)).toBe(false);
  await button(page, "New").hover();
  await page.mouse.down();
  const held = await both(page);
  await expectSame(page, info, held);
  expect(held.engine.equals(before.engine)).toBe(false);
  expect(held.engine.equals(ringed.engine)).toBe(false);
});

test("shows another page in the same place", async ({ page }, info) => {
  await page.evaluate(() => {
    location.hash = encodeURIComponent("one-chat/Chat phone|Drawer");
  });
  await expect(page.locator("#page").getByRole("dialog", { name: "Drawer" })).toBeVisible();
  // It has taken the focus. A page that begins with it doesn't do that.
  await page.locator(":focus").blur();
  const other = await both(page);
  await expectSame(page, info, other);
  await page.goto("about:blank");
  await openPage(page, "one-chat/Chat phone|Drawer");
  expect((await both(page)).engine.equals(other.engine)).toBe(true);
});

test("follows the light, and the size of the window", async ({ page }, info) => {
  const before = await both(page);
  await page.emulateMedia({ colorScheme: "dark" });
  const dark = await both(page);
  await expectSame(page, info, dark);
  expect(dark.engine.equals(before.engine)).toBe(false);
  await page.setViewportSize({ width: 700, height: 500 });
  await expectSame(page, info, await both(page));
});

test("keeps a held button in step with the HTML when night falls", async ({ page }, info) => {
  await button(page, "New").hover();
  await page.mouse.down();
  await page.emulateMedia({ colorScheme: "dark" });
  await expectSame(page, info, await both(page));
  await page.mouse.up();
});

test("follows a page that something around it makes bigger", async ({ page }, info) => {
  await page.evaluate(() => {
    document.documentElement.style.zoom = "1.44";
  });
  const bigger = await both(page);
  // A canvas pixel for each of the screen, or the picture would be blurred or cut off.
  const canvas = page.locator("canvas");
  expect(await canvas.evaluate(({ width }: HTMLCanvasElement) => width)).toBe(390);
  expect((await canvas.boundingBox())?.width).toBeCloseTo(390, 0);
  await expectSame(page, info, bigger, { reach: 2, close: 140 });
});

test("follows a window that goes to a screen with more pixels", async ({ page }) => {
  // No browser changes that for a test, so the page only believes it.
  await page.addInitScript(() => {
    const ask = window.matchMedia.bind(window);
    let density = 1;
    let last: MediaQueryList | undefined;
    Object.defineProperty(window, "devicePixelRatio", { get: () => density });
    window.matchMedia = (query) => {
      const list = ask(query);
      last = query.includes("resolution") ? list : last;
      return list;
    };
    window.addEventListener("density", (event) => {
      density = (event as CustomEvent<number>).detail;
      last?.dispatchEvent(new Event("change"));
    });
  });
  await page.reload();
  await drawnBy(page, "Engine");
  const width = (): Promise<number> =>
    page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.width);
  for (const density of [2, 3, 1]) {
    await page.evaluate((now) => {
      dispatchEvent(new CustomEvent("density", { detail: now }));
    }, density);
    expect(await width()).toBe(390 * density);
  }
});

test("one hears and sees what is on, and what is disabled takes neither focus nor press", async ({
  page,
  browserName,
}, info) => {
  await page.goto("about:blank");
  await openPage(page, "settings/Settings");
  await expect(page.locator("#page")).toMatchAriaSnapshot(`
    - main:
      - button "Mine" [pressed]
      - button "Team"
      - button "Bills" [disabled]
      - heading "Sounds" [level=1]
      - switch "Mute" [checked]
      - switch "Louder at night" [checked=false]
      - switch "Buzz" [checked] [disabled]
      - switch "Blink" [checked=false] [disabled]
      - paragraph: For owners only
      - textbox "Team name" [disabled]
      - textbox "A few words about you"
      - text: Shirt size
      - combobox "Shirt size"
      - combobox "Choose a berth" [disabled]
      - radiogroup "Fit":
        - radio "Slim"
        - radio "Loose"
      - group "Extras":
        - checkbox "Bag"
        - checkbox "Tag"
      - checkbox "Packed" [checked]
      - checkbox "Terms"
      - checkbox "Locked" [checked] [disabled]
      - link "Home"
      - link "You"
      - link "Shop" [disabled]
  `);
  const main = page.locator("#page");
  await expect(main.locator("[aria-current]")).toHaveText("You");
  await expect(main.locator("[aria-current]")).toHaveAttribute("aria-current", "page");
  // Safari goes to buttons and links with Tab only for those who have asked it to.
  if (browserName !== "webkit") {
    const met: string[] = [];
    for (let k = 0; k < 13; k++) {
      await page.keyboard.press("Tab");
      const seen = page.locator(":focus").evaluate((one: HTMLElement) => {
        if (one instanceof HTMLInputElement && (one.type === "radio" || one.type === "checkbox")) {
          return one.labels?.[0]?.innerText ?? "";
        }
        const [chosen] = one instanceof HTMLSelectElement ? one.selectedOptions : [];
        return one.getAttribute("placeholder") ?? chosen?.text ?? one.innerText;
      });
      met.push(await seen);
    }
    expect(met).toEqual([
      ...["Mine", "Team", "Mute", "Louder at night", "A few words about you", "Choose a size"],
      ...["Slim", "Bag", "Tag", "Packed", "Terms", "Home", "You"],
    ]);
    await page.locator(":focus").blur();
  }
  const before = await both(page);
  await expectSame(page, info, before);
  const address = page.url();
  for (const name of ["Bills", "Buzz", "Blink", "Locked", "Shop"]) {
    await main.getByText(name, { exact: true }).hover({ force: true });
    await page.mouse.down();
    expect((await both(page)).engine.equals(before.engine), name).toBe(true);
    await page.mouse.up();
  }
  await main.getByRole("combobox", { name: "Choose a berth" }).click({ force: true });
  await page.keyboard.type("First");
  await main.getByRole("textbox", { name: "Team name" }).click({ force: true });
  await page.keyboard.type("The Owls");
  expect((await both(page)).engine.equals(before.engine)).toBe(true);
  expect(page.url()).toBe(address);
});
