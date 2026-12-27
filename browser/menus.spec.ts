// Menus at their buttons, used like a person uses them: with the mouse, a finger and the keyboard. Most of it once with
// the engine and once without, because nobody should notice who draws.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { Playing } from "#web/play";
import { Board } from "./board";
import { expectSame } from "./pictures";

const PHONE = { width: 390, height: 844 };
/** As the look says it, where the drawing says nothing. */
const APART = 6;
const button = (page: Page, name: string): Locator =>
  page.getByRole("button", { name, exact: true });
const more = (page: Page, row: number): Locator => button(page, "More").nth(row);
/** The one that is open. By this name, its button says that it belongs to it. */
const menu = (page: Page): Locator => page.locator("[id^=qd-]:visible");
const field = (page: Page): Locator => page.getByRole("textbox", { name: "What for?" });
const names = (page: Page): Promise<readonly string[]> =>
  page.getByRole("list", { name: "Plan" }).locator("span").allInnerTexts();

async function openPlans(page: Page, { isPlain = false, count = 5 } = {}): Promise<void> {
  await page.goto(`/menus/index.html?count=${count}${isPlain ? "&plain" : ""}`);
  if (!isPlain) {
    await expect(page.locator("canvas")).toBeVisible();
  }
}
/** The next picture has been drawn. */
const drawn = (page: Page): Promise<unknown> =>
  page.evaluate(
    () =>
      new Promise((then) => {
        requestAnimationFrame(() => setTimeout(then));
      }),
  );
const scrollTo = async (page: Page, top: number): Promise<void> => {
  await page.locator(".v").evaluate((element, to) => {
    element.scrollTop = to;
  }, top);
  await drawn(page);
};
interface Place {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}
const placeOf = (locator: Locator): Promise<Place> =>
  locator.evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { left, right, top, bottom };
  });
/** The menu stands at this button, on the lower side or the upper one, with their right edges in line. */
async function expectAt(page: Page, at: Locator, side: "below" | "above"): Promise<void> {
  const [box, own] = [await placeOf(at), await placeOf(menu(page))];
  const gap = side === "below" ? own.top - box.bottom : box.top - own.bottom;
  expect(gap).toBeCloseTo(APART, 1);
  expect(own.right).toBeCloseTo(box.right, 1);
}

test.use({ viewport: PHONE });
test.beforeEach(({ page }) => {
  // While somebody develops, the page says in the console what is wrong with it. Here, that counts.
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  page.on("console", (message) => expect.soft(message.text()).not.toMatch(/^Plans/));
});

/** A test that runs twice: once the engine draws the page, and once the browser does. */
function always(name: string, use: (page: Page) => Promise<void>, count?: number): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({ page }) => {
      await openPlans(page, { isPlain, ...(count !== undefined && { count }) });
      await use(page);
    });
  }
}

always("a menu opens right below its button, also below that of a row", async (page) => {
  await button(page, "Sort").click();
  await expectAt(page, button(page, "Sort"), "below");
  await page.keyboard.press("Escape");
  for (const row of [3, 0]) {
    await more(page, row).click();
    await expectAt(page, more(page, row), "below");
  }
  // It's the same menu for all of them, and what it does is for the row that somebody has pressed.
  await page.keyboard.press("Escape");
  await more(page, 2).click();
  await expectAt(page, more(page, 2), "below");
  await button(page, "Remove").click();
  await expect(menu(page)).toHaveCount(0);
  expect(await names(page)).toEqual(["Picnic", "Bakery", "Night walk", "Garden"]);
});

always("it goes above its button where there's no room below", async (page) => {
  await button(page, "Add").click();
  await expectAt(page, button(page, "Add"), "below");
  // It's as wide as its button, because what is in it needs less.
  const wide = async (one: Locator): Promise<number> => (await one.boundingBox())?.width ?? 0;
  expect(await wide(menu(page))).toBeCloseTo(await wide(button(page, "Add")), 1);
  await page.setViewportSize({ width: 390, height: 380 });
  await drawn(page);
  await expectAt(page, button(page, "Add"), "above");
  await page.setViewportSize(PHONE);
  await drawn(page);
  await expectAt(page, button(page, "Add"), "below");
});

always(
  "it goes along when the list scrolls, and isn't seen while its button isn't",
  async (page) => {
    await more(page, 4).click();
    await expectAt(page, more(page, 4), "below");
    const before = await placeOf(menu(page));
    await scrollTo(page, 100);
    await expectAt(page, more(page, 4), "below");
    expect((await placeOf(menu(page))).top).toBeCloseTo(before.top - 100, 1);
    await scrollTo(page, 1000);
    await expect(menu(page)).toHaveCount(0);
    await scrollTo(page, 60);
    await expectAt(page, more(page, 4), "below");
    // A press beside it closes it, wherever it has gone meanwhile.
    await page.mouse.click(100, 30);
    await expect(menu(page)).toHaveCount(0);
    await scrollTo(page, 0);
    await expect(menu(page)).toHaveCount(0);
  },
  40,
);

always(
  "whoever types in it isn't disturbed, also when its button goes out of sight",
  async (page) => {
    const name = menu(page).getByRole("textbox");
    await more(page, 4).click();
    await name.click();
    await page.keyboard.press("End");
    await page.keyboard.type("!");
    expect((await names(page))[4]).toBe("Garden!");
    // On a phone, the page also gets smaller for the keyboard, and larger again without it.
    await scrollTo(page, 1000);
    await expect(name).toBeFocused();
    await page.keyboard.type("!");
    await expect(name).toHaveValue("Garden!!");
    const { top, bottom } = await placeOf(menu(page));
    expect(top).toBeGreaterThanOrEqual(8);
    expect(bottom).toBeLessThanOrEqual(PHONE.height - 8);
    await name.blur();
    await expect(menu(page)).toHaveCount(0);
  },
  40,
);

always("with the keyboard, the focus goes into it, through it, and back", async (page) => {
  const own = (name: string): Locator => menu(page).getByRole("button", { name });
  const help = page.getByRole("link", { name: "What is a plan?" });
  for (const key of ["Enter", "Space"]) {
    await more(page, 1).focus();
    await page.keyboard.press(key);
    await expect(own("To the top")).toBeFocused();
    // Nobody can use "Share" right now, so the arrows go past it.
    await page.keyboard.press("ArrowDown");
    await expect(help).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu(page).getByRole("textbox")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(own("Remove")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(own("Remove")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(own("To the top")).toBeFocused();
    await page.keyboard.press("End");
    await expect(own("Remove")).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(menu(page).getByRole("textbox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await expect(more(page, 1)).toBeFocused();
  }
  // What somebody chooses there closes it, and the focus is back as well.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(menu(page)).toHaveCount(0);
  expect((await names(page)).slice(0, 2)).toEqual(["Bakery", "Picnic"]);
});

always(
  "the arrows also go through rows, and in a field they leave its words alone",
  async (page) => {
    const ways = menu(page).locator("[data-press]");
    await button(page, "Sort").focus();
    await page.keyboard.press("Enter");
    await expect(ways.nth(0)).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(ways.nth(1)).toBeFocused();
    await page.keyboard.press("End");
    await expect(ways.nth(2)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu(page)).toHaveCount(0);
    await expect(button(page, "Sort")).toBeFocused();
    expect((await names(page))[0]).toBe("Bakery");
    await button(page, "Add").focus();
    await page.keyboard.press("Enter");
    await expect(field(page)).toBeFocused();
    await page.keyboard.type("ab");
    await page.keyboard.press("Home");
    await page.keyboard.type("x");
    await expect(field(page)).toHaveValue("xab");
    await page.keyboard.press("ArrowDown");
    await expect(button(page, "Create")).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(field(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu(page)).toHaveCount(0);
    expect((await names(page))[0]).toBe("xab");
    await expect(button(page, "Add")).toBeFocused();
  },
);

always("with the mouse, the focus stays, and the arrows go in from there", async (page) => {
  await button(page, "Sort").click();
  await expect(menu(page)).toBeVisible();
  const isInside = (): Promise<boolean> =>
    menu(page).evaluate((element) => element.contains(document.activeElement));
  expect(await isInside()).toBe(false);
  await page.keyboard.press("ArrowDown");
  await expect(menu(page).locator("[data-press]").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button(page, "Sort")).toBeFocused();
  await button(page, "Sort").click();
  await page.keyboard.press("ArrowUp");
  await expect(menu(page).locator("[data-press]").last()).toBeFocused();
  await button(page, "Sort").click();
  await expect(menu(page)).toHaveCount(0);
});

always("a press beside it closes it, and does what it always does", async (page) => {
  await button(page, "Add").click();
  await page.mouse.click(100, 800);
  await expect(menu(page)).toHaveCount(0);
  await button(page, "Add").click();
  // In it, a press on nothing closes nothing.
  const { left, top } = await placeOf(menu(page));
  await page.mouse.click(left + 4, top + 20);
  await expect(field(page)).toBeVisible();
  // One menu goes, and the next one comes.
  await button(page, "Sort").click({ position: { x: 5, y: 5 } });
  await expect(field(page)).toBeHidden();
  await expectAt(page, button(page, "Sort"), "below");
});

always("the button says whether its menu is open, and only that of the right row", async (page) => {
  const bar = page.locator("main > div").first();
  await expect(button(page, "Sort")).toHaveAttribute("aria-expanded", "false");
  await expect(bar).toMatchAriaSnapshot(`
    - heading "Plans"
    - button "Sort" [expanded=false]
  `);
  await button(page, "Sort").click();
  await expect(button(page, "Sort")).toHaveAttribute("aria-expanded", "true");
  const id = await menu(page).getAttribute("id");
  await expect(button(page, "Sort")).toHaveAttribute("aria-controls", id ?? "");
  await expect(menu(page)).not.toHaveAttribute("role");
  await more(page, 3).click();
  await expect(button(page, "Sort")).toHaveAttribute("aria-expanded", "false");
  const open = (): Promise<readonly (string | null)[]> =>
    button(page, "More").evaluateAll((all) => all.map((one) => one.getAttribute("aria-expanded")));
  expect(await open()).toEqual(["false", "false", "false", "true", "false"]);
  await page.keyboard.press("Escape");
  expect(await open()).toEqual(Array.from({ length: 5 }, () => "false"));
});

test("both draw an open menu the same way, wherever it stands", async ({ page }, info) => {
  await openPlans(page, { count: 40 });
  const setPlain = (isPlain: boolean): Promise<void> =>
    page.evaluate((is) => {
      (window as unknown as { playing: Playing }).playing.setPlain(is);
    }, isPlain);
  const same = async (): Promise<void> => {
    await page.mouse.move(1, 1);
    await drawn(page);
    const engine = await page.screenshot({ caret: "hide" });
    await setPlain(true);
    const html = await page.screenshot({ caret: "hide" });
    await setPlain(false);
    await expectSame(page, info, { html, engine });
  };
  await more(page, 5).click();
  await same();
  await page.locator(".v").evaluate((view) => {
    view.scrollTop = 133;
  });
  await same();
  await page.setViewportSize({ width: 360, height: 400 });
  await same();
  await button(page, "Add").click();
  await same();
});

test("Tab goes on behind the button, and backwards to it", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Elsewhere, Tab leaves out buttons");
  await openPlans(page);
  await more(page, 4).press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("Tab");
  await expect(menu(page)).toHaveCount(0);
  await expect(button(page, "Add")).toBeFocused();
  await more(page, 4).press("Enter");
  await page.keyboard.press("Shift+Tab");
  await expect(menu(page)).toHaveCount(0);
  await expect(more(page, 4)).toBeFocused();
});

test("one that is open from the beginning takes neither the focus nor the keys", async ({
  page,
}) => {
  await page.goto("/menus/index.html?open");
  await expectAt(page, button(page, "Sort"), "below");
  await expect(button(page, "Sort")).toHaveAttribute("aria-expanded", "true");
  const focused = (): Promise<string | undefined> =>
    page.evaluate(() => document.activeElement?.tagName);
  expect(await focused()).toBe("BODY");
  await page.keyboard.press("ArrowDown");
  expect(await focused()).toBe("BODY");
  await page.keyboard.press("Escape");
  await expect(menu(page)).toHaveCount(0);
});

test("it stays at its button in the dark", async ({ page }) => {
  await openPlans(page);
  await more(page, 3).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await drawn(page);
  await expectAt(page, more(page, 3), "below");
  await expect(more(page, 3)).toHaveAttribute("aria-expanded", "true");
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true });
  test("a finger opens it, and a tap beside it closes it", async ({ page }) => {
    await openPlans(page);
    await button(page, "Add").tap();
    await expectAt(page, button(page, "Add"), "below");
    // No keyboard comes up before somebody taps the field.
    await expect(field(page)).not.toBeFocused();
    await field(page).tap();
    await expect(field(page)).toBeFocused();
    await page.touchscreen.tap(100, 30);
    await expect(menu(page)).toHaveCount(0);
  });
});

test("on a board it stands at its button, and goes along when somebody else pulls that elsewhere", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const text = `Home: screen, 390 x 700
  Bar: row, 60 high
    Title: title "Plans", rest
    More: button "More"
  List: rest
  Foot: row, 60 high
  Menu: 160 x 120, over Home, below More, right, only in open
`;
  const [ada, ben] = await Board.together(page, text);
  const { x, y, wide, high } = await ada.where("Home: open");
  await ada.press([x + wide / 2, y + high / 2]);
  /** How far the menu is below the button, how far above it, and how far its right edge is from that of the button. */
  const from = async (path: string): Promise<readonly number[]> => {
    const [at, own] = [await ada.where(path), await ada.where("Home.Menu")];
    const zoom = (await ada.where("Home")).wide / 390;
    const [below, above] = [own.y - at.y - at.high, at.y - own.y - own.high];
    // There is a zero below zero, and it's another one for a test.
    return [below, above, at.x + at.wide - own.x - own.wide].map(
      (far) => Math.round(far / zoom) + 0,
    );
  };
  expect(await from("Home.Bar.More")).toEqual([APART, expect.any(Number), 0]);
  const start = await ben.spot("Home.Bar.More");
  await ben.press(start);
  await ben.pull(start, await ben.spot("Home.Foot", 0.9));
  await expect.poll(async () => (await ada.kept()).text).toMatch(/Foot: .*\n +"More"/);
  // Below it there is no room any more. The page of whoever only looks takes a moment to get there.
  await expect.poll(() => from("Home.Foot.More")).toEqual([expect.any(Number), APART, 0]);
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});
