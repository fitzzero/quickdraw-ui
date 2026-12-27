// The ink that everything is drawn in. One chooses it at the edge of the window, and only other people have a color.
import { expect, type FrameLocator, type Locator, type Page, test } from "playwright/test";
import { type Ink, ink, type InkName } from "#skin/ink";
import { Board } from "./board";
import { colorsAt, expectSame } from "./pictures";

test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: { width: 1280, height: 720 } });

const PAGE = `Page: screen, 390 x 600
  Day: field "Which day?"
  Save: button "Save"
`;
const dot = (within: Page | FrameLocator, name: InkName): Locator =>
  within.getByRole("group", { name: "Ink" }).getByRole("button", { name, exact: true });
const css = (color = 0): string => `#${(color >>> 8).toString(16).padStart(6, "0")}`;
const sideOf = ({ day, night }: Ink, isDark = false): Ink["day"] => (isDark ? night : day);
/** The colors of these spots of the window, as somebody sees them. */
const seenAt = async (page: Page, ...at: readonly (readonly [number, number])[]) =>
  colorsAt(page, await page.screenshot(), at);

test("one press, and all of the board is in another ink, also the next time", async ({
  page,
}, info) => {
  const board = await Board.with(page, PAGE);
  const before = await board.kept();
  await board.press(await board.spot("Page.Save"));
  await expect(board.button("Name: Save")).toBeVisible();
  const { x, y, wide } = await board.where("Page.Save");
  // Beside the page, on its edge at the middle of the button, and in the button.
  const spots = [
    [60, 200],
    [x + wide / 2, y + 0.5],
    [x + 6, y + 20],
  ] as const;
  for (const isDark of [false, true]) {
    await page.emulateMedia({ colorScheme: isDark ? "dark" : "light" });
    for (const name of ["green", "bone", "violet"] as const) {
      await dot(page, name).click();
      await expect(dot(page, name)).toHaveAttribute("aria-pressed", "true");
      await board.rest();
      const { board: around, press } = sideOf(ink(name), isDark);
      const [ground, , inside] = await seenAt(page, ...spots);
      expect([ground, inside], name).toEqual([css(around.fill), css(press.fill)]);
    }
  }
  // It's about how things look. So nothing is drawn or gone, and what was selected still is.
  expect(await board.kept()).toEqual(before);
  await expect(board.button("Name: Save")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.mouse.move(1, 1);
  await board.rest();
  const drawn = await page.screenshot();
  await page.reload();
  await expect(dot(page, "violet")).toHaveAttribute("aria-pressed", "true");
  await board.rest();
  await expectSame(page, info, { html: await page.screenshot(), engine: drawn });
  expect(board.errors).toEqual([]);
});

test("the app hears each time that it's another ink, and not when it's the same", async ({
  page,
}) => {
  const board = await Board.with(page, PAGE);
  const kept = (): Promise<string | null> =>
    page.evaluate(() => localStorage.getItem("quickdraw-ink"));
  expect(await kept()).toBeNull();
  await dot(page, "amber").click();
  expect(await kept()).toBe("amber");
  await page.evaluate(() => localStorage.setItem("quickdraw-ink", "nothing heard"));
  await dot(page, "amber").click();
  expect(await kept()).toBe("nothing heard");
  // The board can be gone when somebody presses.
  await page.evaluate(() => (window as unknown as { board: { close(): void } }).board.close());
  await dot(page, "blue").click();
  expect(await kept()).toBe("nothing heard");
  expect(board.errors).toEqual([]);
});

test("each of two people has an ink, and nobody else's color looks like that", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 760 });
  const [ada, ben] = await Board.together(page, PAGE);
  const own = (locator: Locator, name: string): Promise<string> =>
    locator.evaluate((one, what) => getComputedStyle(one).getPropertyValue(what), name);
  const [bens, adas] = [ada.button("Follow Ben"), ben.button("Follow Ada")];
  const before = [await own(bens, "--own"), await own(adas, "--own")];
  const others = page.frameLocator("iframe[title=Ben]");
  // Ada is nearly blue for him. So once that's what he draws in, she gets another color.
  await dot(others, "blue").click();
  await expect
    .poll(() => own(ben.part("bar"), "--hand"))
    .toBe(`${css(ink("blue").day.board.hand)}ff`);
  const after = await own(adas, "--own");
  expect(after).not.toBe(before[1]);
  expect(after).toMatch(/^#[0-9a-f]{6}ff$/);
  // For herself, nothing is another one, nor is he.
  expect(await own(ada.part("bar"), "--hand")).toBe(`${css(ink("bone").day.board.hand)}ff`);
  expect(await own(bens, "--own")).toBe(before[0]);
  // And she keeps the new one while he goes back.
  await dot(others, "bone").click();
  await expect
    .poll(() => own(ben.part("bar"), "--hand"))
    .toBe(`${css(ink("bone").day.board.hand)}ff`);
  expect(await own(adas, "--own")).toBe(after);
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

test("in the lab, every page is in it, whoever draws the page, and so is the board", async ({
  page,
}, info) => {
  const middle = page.locator(".slide:not([inert])");
  const picture = (): Promise<Buffer> => middle.locator(".frame").screenshot();
  const press = (name: string): Promise<void> =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.setViewportSize({ width: 1700, height: 1100 });
  await page.goto("/?still");
  await press("example");
  for (const name of ["amber", "violet"] as const) {
    await dot(page, name).click();
    await expect(middle.locator("canvas")).toBeVisible();
    const engine = await picture();
    await press("browser");
    await expect(middle.locator("canvas")).toBeHidden();
    await expectSame(page, info, { html: await picture(), engine });
    await press("engine");
    const { x = 0, y = 0 } = (await middle.locator(".frame").boundingBox()) ?? {};
    // In the page, and around it.
    const seen = await seenAt(page, [x + 5, y + 200], [x - 60, y + 200]);
    expect(seen, name).toEqual([css(ink(name).day.depths[0]), css(ink(name).day.board.fill)]);
  }
  await page.getByRole("link", { name: "A board to draw on" }).click();
  await expect(dot(page, "violet")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("A box, to begin a page.")).toBeVisible();
  expect(await seenAt(page, [60, 200])).toEqual([css(ink("violet").day.board.fill)]);
});

test("the dots near a hand are brighter while it draws, and as before once it lets go", async ({
  page,
}) => {
  const board = await Board.open(page);
  // The hand pulls to the right and down. So beyond it there is nothing but dots.
  const [from, to] = [
    [200, 160],
    [420, 380],
  ] as const;
  const clip = { x: to[0] + 8, y: to[1] + 8, width: 110, height: 110 };
  const picture = async (): Promise<Buffer> => {
    await board.rest();
    return page.screenshot({ clip });
  };
  await page.mouse.move(...to);
  const before = await picture();
  await board.down(from);
  await board.move(from, to);
  const drawing = await picture();
  expect(drawing.equals(before)).toBe(false);
  await page.keyboard.press("Escape");
  await board.up();
  expect((await picture()).equals(before)).toBe(true);
  // Whoever only pushes the board draws nothing.
  await page.mouse.move(...to);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(to[0] + 40, to[1]);
  await page.mouse.move(...to);
  expect((await picture()).equals(before)).toBe(true);
  await page.mouse.up({ button: "middle" });
  expect(board.errors).toEqual([]);
});
