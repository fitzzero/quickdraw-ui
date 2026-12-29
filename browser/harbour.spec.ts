// The harbour in demo/harbour: a page as an app would build it, with a scene, a chart and a flight between them. Everything
// somebody does there stands in the address, and all of its pages say the same number for the same moment.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { Hatch } from "../demo/harbour/main";
import { countIn, rests } from "./counts";
import { photoOf } from "./pictures";
import { PATIENT } from "./waits";

type Shown = Window & { hatch: Hatch };
test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

async function open(page: Page, query: string): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  // The page looks after itself while somebody develops, and says so when a list does something for nothing. Browsers say other
  // things there as well.
  page.on("console", (message) => expect.soft(message.text()).not.toMatch(/^(Harbour|Power|Wall)/));
  await countIn(page);
  await page.goto(`/harbour/${query}`);
  await expect(page.locator("canvas")).toBeVisible();
  await rests(page);
}
const now = (page: Page) => page.evaluate(() => (window as unknown as Shown).hatch.now());
const button = (page: Page, name: string): Locator =>
  page.getByRole("button", { name, exact: true });
const asks = (page: Page): string => new URL(page.url()).search;

test("a thing leads into the power of its kind, and the way in is the way out", async ({
  page,
}) => {
  await open(page, "?still");
  await expect(page.getByRole("heading", { name: "Harbour" })).toBeVisible();
  const live = await page.getByText(/of 32 kW/).innerText();
  await button(page, "Crane 4").click();
  await expect(page.getByRole("heading", { name: "Power of the cranes" })).toBeVisible();
  await rests(page);
  // The mouse can be on the chart by now, and then it also says which moment that is.
  expect(asks(page)).toContain("?still&page=power&path=day-0,crane&lane=crane-4");
  await expect(button(page, "Crane 4")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Back").click();
  await expect(page.getByRole("heading", { name: "Harbour" })).toBeVisible();
  await rests(page);
  expect(asks(page)).toBe("?still");
  // The whole harbour used as much at 19:00 as the first page says right now.
  await button(page, "24 h").click();
  await expect(page.getByRole("heading", { name: "Power of the harbour" })).toBeVisible();
  await rests(page);
  await expect(page.getByText(/of 32 kW/)).toHaveText(live);
  // Two presses on a lane go into it, and the browser's own button leads out again.
  await button(page, "Boats").click();
  await rests(page);
  await button(page, "Boats").click();
  await expect(page.getByRole("heading", { name: "Power of the boats" })).toBeVisible();
  await rests(page);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Power of the harbour" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Harbour" })).toBeVisible();
});

test("one plays the last day, and Escape stops it", async ({ page }) => {
  await open(page, "?still");
  const numbers = page.getByText(/of 32 kW/);
  const live = await numbers.innerText();
  await expect(page.getByText("Fishing boat")).toHaveCount(0);
  await button(page, "Play the day").click();
  await expect(button(page, "Stop")).toHaveAttribute("aria-pressed", "true");
  // It comes at about half past nine, and leaves again.
  await expect(page.getByText("Fishing boat").first()).toBeAttached(PATIENT);
  expect(await numbers.innerText()).not.toBe(live);
  const { quarter = 0 } = await now(page);
  await expect.poll(async () => (await now(page)).quarter, PATIENT).toBeGreaterThan(quarter);
  await page.keyboard.press("Escape");
  await expect(button(page, "Play the day")).toBeVisible();
  await expect(numbers).toHaveText(live);
  await rests(page);
});

test("somebody finds one of them, and only looks at one kind", async ({ page }) => {
  await open(page, "?still");
  const list = page.getByRole("list", { name: "Work" });
  const row = list.getByRole("button", { name: /^Night boat/ });
  await row.click();
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await rests(page);
  expect(asks(page)).toBe("?still&thing=night");
  await row.click();
  await expect(row).not.toHaveAttribute("aria-pressed");
  // Whoever points at a tower finds it in the list.
  await button(page, "Crane 4").hover();
  await expect(list.getByRole("button", { name: /^Crane 4/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(page, "Cranes").click();
  await expect(page.getByText("Night boat")).toHaveCount(0);
  await rests(page);
  expect(asks(page)).toBe("?still&kind=crane");
  await button(page, "All").click();
  await expect(page.getByText("Night boat").first()).toBeAttached();
  await button(page, "2 things need a look").click();
  await expect(page.getByRole("dialog")).toContainText("without a flag");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the same address is always the same picture", async ({ page }) => {
  for (const query of [
    "?still&kind=boat&thing=ferry",
    "?still&quarter=40",
    "?still&page=power&path=&at=1768338000",
    "?still&page=wall",
  ]) {
    await open(page, query);
    const first = await photoOf(page);
    await open(page, query);
    expect((await photoOf(page)).equals(first), query).toBe(true);
  }
});

test("on a phone, all of it is flat, and there's one page after the other", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "?still");
  await expect(page.getByRole("heading", { name: "Harbour" })).toBeVisible();
  await page.getByRole("button", { name: /^Power, / }).click();
  await expect(page.getByRole("heading", { name: "Power of the harbour" })).toBeVisible();
  await rests(page);
  await expect(button(page, "Boats")).toBeVisible();
  await button(page, "Back").click();
  await expect(page.getByRole("heading", { name: "Harbour" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
});

test("the strip at the bottom has room for its words, however narrow the window is", async ({
  page,
}) => {
  // With wide letters, "away since 14:02" takes two lines in the first one. In the last one, it does so with any.
  for (const [width, height] of [
    [1360, 860],
    [1100, 800],
    [920, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await open(page, "?still");
    const strip = button(page, "On a wall").locator("..");
    await expect(strip).toContainText("away since 14:02");
    const outside = await strip.evaluate((element) => {
      const { bottom } = element.getBoundingClientRect();
      // So much stays free at its edge.
      const end = bottom - 8;
      return [...element.querySelectorAll("*")]
        .filter((one) => one.childElementCount === 0 && one.getBoundingClientRect().bottom > end)
        .map(({ textContent }) => textContent);
    });
    expect(outside, `${width} wide`).toEqual([]);
  }
});
