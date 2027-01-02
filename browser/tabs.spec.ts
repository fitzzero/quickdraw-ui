// Accessible tabs and disclosure folds from arrows in the drawing: roving Tab stop,
// synchronous ArrowLeft/ArrowRight/ArrowUp/ArrowDown/Home/End switching, row.scrolls visibility,
// per-row many folds, ahead write() parity, engine vs browser pixels, axe, "Try", and the lab.
import { expect, type Page, test } from "playwright/test";
import { bringAxe, wrongOn } from "./axe";
import { expectSame, photoOf } from "./pictures";
import { runApp } from "./run-app";
import type { TabsApp } from "./tabs-app";
import { Trying } from "./trying";
import { focus } from "./waits";

type Host = Window & { tabsApp: TabsApp };

test.use({
  viewport: { width: 820, height: 1100 },
  contextOptions: { reducedMotion: "reduce" },
});
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});

async function openTabs(page: Page, isPlain = false): Promise<void> {
  await runApp(page, "tabs-app.ts", [760, 1060], isPlain);
}

test("switches tabs with ArrowRight, ArrowLeft, Home, and End in one Tab stop, and vertical tabs with ArrowDown and ArrowUp", async ({
  page,
  browserName,
}) => {
  await openTabs(page);
  const mine = page.getByRole("tab", { name: "Mine", exact: true });
  const team = page.getByRole("tab", { name: "Team", exact: true });
  const plan = page.getByRole("tab", { name: "Plan", exact: true });

  await expect(mine).toHaveAttribute("aria-selected", "true");
  await expect(mine).toHaveAttribute("tabindex", "0");
  await expect(team).toHaveAttribute("aria-selected", "false");
  await expect(team).toHaveAttribute("tabindex", "-1");
  await expect(plan).toHaveAttribute("tabindex", "-1");
  await expect(page.getByRole("tabpanel", { name: "Mine" })).toBeVisible();

  // Roving tabindex: Tab from the active tab moves straight into the pane's first control, skipping peer tabs.
  await focus(mine);
  if (browserName !== "webkit") {
    await page.keyboard.press("Tab");
    await expect(page.getByRole("textbox", { name: "Your name" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(mine).toBeFocused();
  }

  // ArrowRight activates "Team" synchronously before keydown finishes.
  await page.keyboard.press("ArrowRight");
  await expect(team).toBeFocused();
  await expect(team).toHaveAttribute("aria-selected", "true");
  await expect(team).toHaveAttribute("tabindex", "0");
  await expect(mine).toHaveAttribute("aria-selected", "false");
  await expect(mine).toHaveAttribute("tabindex", "-1");
  await expect(page.getByRole("tabpanel", { name: "Team" })).toContainText("Five people");

  // End -> Plan, ArrowRight wraps -> Mine, ArrowLeft wraps -> Plan, Home -> Mine.
  await page.keyboard.press("End");
  await expect(plan).toBeFocused();
  await expect(page.getByRole("tabpanel", { name: "Plan" })).toContainText("Free plan");

  await page.keyboard.press("ArrowRight");
  await expect(mine).toBeFocused();
  await expect(page.getByRole("tabpanel", { name: "Mine" })).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(plan).toBeFocused();

  await page.keyboard.press("Home");
  await expect(mine).toBeFocused();
  await expect(mine).toHaveAttribute("aria-selected", "true");

  // Vertical tablist uses ArrowDown and ArrowUp, and ignores ArrowRight.
  const north = page.getByRole("tab", { name: "North", exact: true });
  const south = page.getByRole("tab", { name: "South", exact: true });
  await focus(north);
  await page.keyboard.press("ArrowRight");
  await expect(north).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await expect(south).toBeFocused();
  await expect(south).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "South" })).toContainText("Harbour south");
  await page.keyboard.press("ArrowUp");
  await expect(north).toBeFocused();
  await expect(north).toHaveAttribute("aria-selected", "true");
});

test("keeps the active tab in sight in a scrolling tab bar without yanking manual scrolls", async ({
  page,
}) => {
  await openTabs(page);
  const scroller = page.getByRole("tablist", { name: "Many" }).locator("..");
  const tab1 = page.getByRole("tab", { name: "Tab 1", exact: true });
  const tab7 = page.getByRole("tab", { name: "Tab 7", exact: true });
  const tab8 = page.getByRole("tab", { name: "Tab 8", exact: true });

  const isInsideScroller = (name: string): Promise<boolean> =>
    page.getByRole("tab", { name, exact: true }).evaluate((tab) => {
      const view = tab.closest(".v") as HTMLElement;
      const [t, v] = [tab.getBoundingClientRect(), view.getBoundingClientRect()];
      return t.left >= v.left - 1 && t.right <= v.right + 1;
    });

  // Tab 7 starts active at the far right of the 260px scrolling bar and is scrolled into sight on open.
  await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(40);
  expect(await isInsideScroller("Tab 7")).toBe(true);

  // Home scrolls back to Tab 1; End scrolls forward to Tab 8.
  await focus(tab7);
  await page.keyboard.press("Home");
  await expect(tab1).toHaveAttribute("aria-selected", "true");
  expect(await isInsideScroller("Tab 1")).toBe(true);

  await page.keyboard.press("End");
  await expect(tab8).toHaveAttribute("aria-selected", "true");
  expect(await isInsideScroller("Tab 8")).toBe(true);

  // Manual scroll followed by an unrelated state update keeps the user's manual scrollLeft.
  await scroller.evaluate((el) => {
    el.scrollLeft = 35;
  });
  await page.evaluate(() => (window as unknown as Host).tabsApp.update({ counter: 9 }));
  expect(await scroller.evaluate((el) => Math.round(el.scrollLeft))).toBe(35);
});

test("keeps a screen.scrolls page at scrollTop 0 when tabs sit below the fold, and defers tablist scrolling when mounted hidden", async ({
  page,
}) => {
  await openTabs(page);
  await page.evaluate(() => (window as unknown as Host).tabsApp.mountTall({ scrollTab: "t7" }));

  const pageScroller = page.locator("main > .v");
  const listScroller = page.getByRole("tablist", { name: "TallMany" }).locator("..");
  const tab1 = page.getByRole("tab", { name: "Tab 1", exact: true });
  const tab7 = page.getByRole("tab", { name: "Tab 7", exact: true });
  const tab8 = page.getByRole("tab", { name: "Tab 8", exact: true });

  // On open: the scrolling tablist brings Tab 7 into sight horizontally, while outer page scrollTop stays 0.
  await expect.poll(() => listScroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(40);
  expect(await pageScroller.evaluate((el) => el.scrollTop)).toBe(0);

  // State-driven and arrow/Home/End tab switches move only the tablist's scrollLeft, never outer scrollTop.
  await page.evaluate(() =>
    (window as unknown as Host).tabsApp.update({ tab: "team", scrollTab: "t1" }),
  );
  await expect(tab1).toHaveAttribute("aria-selected", "true");
  expect(await listScroller.evaluate((el) => el.scrollLeft)).toBe(0);
  expect(await pageScroller.evaluate((el) => el.scrollTop)).toBe(0);

  await tab1.evaluate((el: HTMLElement) => el.focus({ preventScroll: true }));
  await page.keyboard.press("End");
  await expect(tab8).toHaveAttribute("aria-selected", "true");
  await expect.poll(() => listScroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(40);
  expect(await pageScroller.evaluate((el) => el.scrollTop)).toBe(0);

  await page.keyboard.press("Home");
  await expect(tab1).toHaveAttribute("aria-selected", "true");
  expect(await listScroller.evaluate((el) => el.scrollLeft)).toBe(0);
  expect(await pageScroller.evaluate((el) => el.scrollTop)).toBe(0);

  // Mounting hidden (clientWidth === 0) and switching tabs while hidden defers scrollLeft until revealed.
  const hiddenScrollLeft = await page.evaluate(async () => {
    const app = (window as unknown as Host).tabsApp;
    app.mountTall({ scrollTab: "t1" }, true);
    app.update({ scrollTab: "t8" });
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return (
      document.querySelector('[role="tablist"][aria-label="TallMany"]')?.parentElement
        ?.scrollLeft ?? -1
    );
  });
  expect(hiddenScrollLeft).toBe(0);
  await page.evaluate(() => (window as unknown as Host).tabsApp.reveal());
  await expect.poll(() => listScroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(40);
  expect(await pageScroller.evaluate((el) => el.scrollTop)).toBe(0);
  await expect(tab7).toHaveAttribute("aria-selected", "false");
});

test("unfolds single and many-row disclosures independently, keeps two tab rows independent, matches browser pixels, and passes axe", async ({
  page,
  browserName,
}, info) => {
  await openTabs(page);

  // Two tab rows on one page stay independent.
  await page.getByRole("tab", { name: "Team", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Day", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.getByRole("tab", { name: "Week", exact: true }).click();
  await expect(page.getByRole("tabpanel", { name: "Week" })).toContainText("All seven days");
  await expect(page.getByRole("tabpanel", { name: "Team" })).toContainText("Five people");

  // Single fold and many-row folds toggle independently.
  const detailsBtn = page.getByRole("button", { name: "Price details", exact: true });
  await expect(detailsBtn).toHaveAttribute("aria-expanded", "false");
  await detailsBtn.click();
  await expect(detailsBtn).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Tax included")).toBeVisible();

  const costQ = page.getByRole("button", { name: "What does it cost?", exact: true });
  const exportQ = page.getByRole("button", { name: "Can I export?", exact: true });
  const offlineQ = page.getByRole("button", { name: "Does it work offline?", exact: true });
  await expect(costQ).toHaveAttribute("aria-expanded", "false");
  await costQ.click();
  await offlineQ.click();
  await expect(costQ).toHaveAttribute("aria-expanded", "true");
  await expect(exportQ).toHaveAttribute("aria-expanded", "false");
  await expect(offlineQ).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Nothing.")).toBeVisible();
  await expect(page.getByText("Reads stay open.")).toBeVisible();
  await expect(page.getByText("Any time.")).toBeHidden();

  // Engine vs browser pixel parity across active tabs and unfolded disclosures.
  await page.mouse.move(1, 1);
  const enginePhoto = await photoOf(page);
  await page.evaluate(() => (window as unknown as Host).tabsApp.setPlain(true));
  await expectSame(page, info, { html: await photoOf(page), engine: enginePhoto }, { close: 90 });

  if (browserName === "chromium") {
    await bringAxe(page);
    expect(await wrongOn(page)).toEqual([]);

    // Verify ahead write() HTML and live Twin attributes match on hydration.
    const { aheadHtml, isTaken } = await page.evaluate(() =>
      (window as unknown as Host).tabsApp.mountAhead({ tab: "team", openFaq: ["cost"] }),
    );
    expect(isTaken).toBe(true);
    expect(aheadHtml).toContain('role="tab" aria-selected="true"');
    await expect(page.getByRole("tab", { name: "Team", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(await wrongOn(page)).toEqual([]);
  }
});

test("follows tab and fold arrows without code in Try on a board and in the lab", async ({
  page,
}) => {
  const drawingText = `Settings: screen, 390 x 700
  Heading: title "Settings"
  Ways: row
    Mine: button "Mine"
    Team: button "Team"
  Pane: rest
    My name: field "Your name", only in mine
    Members: text "Five people", only in team
  Help:
    Entry: many
      Question: button "What does it cost?", example
      Answer: text "Nothing.", example, only in open

Mine -> My name: shows
Team -> Members: shows
Question -> Answer: unfolds
`;
  const trying = await Trying.open(page, {
    text: drawingText,
    places: { Settings: [0, 0] },
    at: "Settings",
  });
  const over = page.locator(".over");
  await expect(over.getByRole("tab", { name: "Mine" })).toHaveAttribute("aria-selected", "true");
  await over.getByRole("tab", { name: "Team" }).click();
  await expect(over.getByRole("tab", { name: "Team" })).toHaveAttribute("aria-selected", "true");
  await expect(over.getByText("Five people")).toBeVisible();

  // In sample/Try, row 0 starts open and row 1 starts closed; clicking each toggles only that row.
  const questions = over.getByRole("button", { name: "What does it cost?" });
  await expect(questions.nth(0)).toHaveAttribute("aria-expanded", "true");
  await expect(questions.nth(1)).toHaveAttribute("aria-expanded", "false");
  await questions.nth(0).click();
  await expect(questions.nth(0)).toHaveAttribute("aria-expanded", "false");
  await questions.nth(1).click();
  await expect(questions.nth(1)).toHaveAttribute("aria-expanded", "true");
  await trying.back.click();
  await trying.isBack();

  // Now open the Tabs and Questions parts directly in the lab (which runs Trial without app code).
  await page.setViewportSize({ width: 1280, height: 900 });
  const alone = page.locator(".alone");
  await page.goto("/#part-tabs/Settings?state=usual");
  await expect(page.locator("canvas:visible")).toHaveCount(1);
  await alone.getByRole("tab", { name: "Team", exact: true }).click();
  await expect(alone.getByRole("tab", { name: "Team", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(alone.getByText("Five people share this place.")).toBeVisible();

  await page.goto("/#part-questions/Help?state=usual");
  await expect(page.locator("canvas:visible")).toHaveCount(1);
  const labQuestions = alone.getByRole("button", { name: "What does it cost?" });
  await expect(labQuestions.nth(0)).toHaveAttribute("aria-expanded", "true");
  await labQuestions.nth(0).click();
  await expect(labQuestions.nth(0)).toHaveAttribute("aria-expanded", "false");
});
