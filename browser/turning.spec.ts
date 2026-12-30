// Page Down and its like move the list of a page, wherever the focus is. A page fills its window, so a browser finds
// nothing that it could move with them by itself.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { TriedLab } from "../demo/tried/main";
import { list, open, shelves } from "./place";
import { draft, drawn, fromEnd, messages, openTalk, type Talk } from "./talk";
import { nothingFor, stops } from "./waits";

test.use({ viewport: { width: 390, height: 844 }, contextOptions: { reducedMotion: "reduce" } });
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});
const topOf = async (page: Page, view: Locator): Promise<number> => {
  await drawn(page);
  return view.evaluate(({ scrollTop }) => scrollTop);
};
/** So far one goes with one page. A bit of what one saw stays in sight. */
const pageOf = (view: Locator): Promise<number> =>
  view.evaluate(({ clientHeight }) => Math.max(clientHeight * 0.875, clientHeight - 40));
/** Presses these keys, and says where the list is after each of them. */
async function press(page: Page, view: Locator, ...keys: readonly string[]): Promise<number[]> {
  const found: number[] = [];
  for (const key of keys) {
    await page.keyboard.press(key);
    found.push(await topOf(page, view));
  }
  return found;
}
const openChats = (page: Page): Promise<unknown> =>
  page.goto("/chats/index.html?every=0&count=60&plain");
const close = (found: readonly number[], wanted: readonly number[]): void => {
  expect(found).toHaveLength(wanted.length);
  found.forEach((one, k) =>
    expect(Math.abs(one - (wanted[k] ?? 0)), `key ${k + 1}`).toBeLessThan(1.1),
  );
};

test("a list goes on and back by a page, and to both of its ends", async ({ page }) => {
  await openChats(page);
  const view = page.locator(".v");
  const [one, long] = [
    await pageOf(view),
    await view.evaluate(({ scrollHeight, clientHeight }) => scrollHeight - clientHeight),
  ];
  const keys = ["PageDown", "Space", "PageUp", "Shift+Space", "PageUp", "End", "PageDown", "Home"];
  close(await press(page, view, ...keys), [one, 2 * one, one, 0, 0, long, long, 0]);
});

test("one that opens at its end does so, too", async ({ page }) => {
  await openTalk(page, { isPlain: true });
  const view = messages(page);
  const [one, long] = [
    await pageOf(view),
    await view.evaluate(({ scrollHeight, clientHeight }) => scrollHeight - clientHeight),
  ];
  const keys = ["PageUp", "Shift+Space", "PageDown", "Home", "PageUp", "Space", "End", "PageDown"];
  close(await press(page, view, ...keys), [-one, -2 * one, -one, -long, -long, one - long, 0, 0]);
});

test("whoever types or uses a button keeps the keys for that", async ({ page }) => {
  await openChats(page);
  const view = page.locator(".v");
  const field = page.getByRole("textbox", { name: "Write a message" });
  await field.fill("Hello");
  await press(page, view, "Home", "Space", "End", "Space", "a");
  await expect(field).toHaveValue(" Hello a");
  expect(await topOf(page, view)).toBe(0);
  // It has one line, so nobody turns a page in there. Whoever writes can still read further.
  const one = await pageOf(view);
  close(await press(page, view, "PageDown", "PageDown", "PageUp"), [one, 2 * one, one]);
  // The space presses a button, and in the dialog that opens there is nothing to scroll.
  await page.getByRole("button", { name: "New", exact: true }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("dialog")).toBeVisible();
  close(await press(page, view, "PageDown", "PageUp"), [one, one]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  close(await press(page, view, "PageUp"), [0]);
  // In a row, they go from one to the other.
  const row = page.locator("[data-press]");
  await row.first().focus();
  await page.keyboard.press("End");
  await expect(row.last()).toBeFocused();
});

test("it's the largest list, unless the focus is in another one", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 600 });
  await open(page, true);
  const one = await pageOf(list(page));
  close(await press(page, list(page), "PageDown"), [one]);
  expect(await topOf(page, shelves(page))).toBe(0);
  // The browser moves that one by itself, and in its own way.
  await shelves(page).getByRole("link").first().focus();
  await page.keyboard.press("PageDown");
  await expect.poll(() => topOf(page, shelves(page))).toBeGreaterThan(50);
  expect(await topOf(page, list(page))).toBeCloseTo(one, 0);
});

test("an app can use a key for something of its own", async ({ page }) => {
  await openChats(page);
  const view = page.locator(".v");
  await page.evaluate(() => {
    window.addEventListener("keydown", (event) => {
      if (event.key === " ") {
        event.preventDefault();
      }
    });
  });
  const one = await pageOf(view);
  close(await press(page, view, "Space", "PageDown"), [0, one]);
});

test("at its end, a list leaves the key to others", async ({ page }) => {
  await openChats(page);
  // Another page beside this one would look whether a key is still free, too.
  const free = await page.evaluateHandle(() => {
    const keys: string[] = [];
    window.addEventListener("keydown", (event) => {
      setTimeout(() => setTimeout(() => event.defaultPrevented || keys.push(event.key)));
    });
    return keys;
  });
  await press(page, page.locator(".v"), "Home", "PageDown", "End", "PageDown", "End", "PageUp");
  expect(await free.jsonValue()).toEqual(["Home", "PageDown", "End"]);
});

test("a page that has closed right after the key moves nothing", async ({ page }) => {
  await openTalk(page, { isPlain: true });
  await page.evaluate(() => {
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "PageUp", bubbles: true }));
    (window as unknown as Talk).playing.close();
  });
  expect(await topOf(page, messages(page))).toBe(0);
});

test("in a longer document, the browser moves that", async ({ page }) => {
  await openChats(page);
  const content =
    "html,body{height:auto!important;overflow:visible!important}#app{margin-bottom:3000px}";
  await page.addStyleTag({ content });
  await page.keyboard.press("PageDown");
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  expect(await topOf(page, page.locator(".v"))).toBe(0);
  // From a field, not every browser does that. But no list goes along with it.
  await page.getByRole("textbox").first().focus();
  await page.keyboard.press("PageDown");
  await nothingFor(page, 300);
  expect(await topOf(page, page.locator(".v"))).toBe(0);
});

test("whoever presses twice gets twice as far", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openChats(page);
  const view = page.locator(".v");
  const one = await pageOf(view);
  // One right after the other. Between two real presses, a busy machine can take so long that a list would be there by then.
  await page.evaluate(() => {
    for (let time = 0; time < 2; time++) {
      const down = { key: "PageDown", bubbles: true, cancelable: true };
      document.body.dispatchEvent(new KeyboardEvent("keydown", down));
    }
  });
  await expect.poll(() => topOf(page, view)).toBeCloseTo(2 * one, 0);
});

test("a list is a stop for Tab for as long as nobody can use anything in it", async ({
  page,
  browserName,
}) => {
  await openTalk(page, { isPlain: true });
  const older = (left: number): Promise<void> =>
    page.evaluate((count) => (window as unknown as Talk).set(() => ({ older: count })), left);
  await expect(messages(page)).toHaveAttribute("tabindex", "-1");
  // The button is still in the page, but nobody sees it. And then one of the messages has a link.
  await older(0);
  await expect(page.locator("button", { hasText: "Older messages" })).toBeHidden();
  await expect(messages(page).getByRole("link")).not.toHaveCount(0);
  await expect(messages(page)).toHaveAttribute("tabindex", "-1");
  await page.evaluate(() =>
    (window as unknown as Talk).set(({ messages: all }) => ({
      messages: all.filter(({ says }) => !says.includes("](")),
    })),
  );
  await expect(messages(page).getByRole("link")).toHaveCount(0);
  await expect(messages(page)).toHaveAttribute("tabindex", "0");
  await draft(page).focus();
  // Safari goes to anything but fields only for those who have asked it to.
  if (browserName !== "webkit") {
    await page.keyboard.press("Shift+Tab");
    await expect(messages(page)).toBeFocused();
    await page.keyboard.press("Home");
    await expect.poll(() => fromEnd(page)).toBeGreaterThan(1000);
  }
  await older(20);
  await expect(messages(page)).toHaveAttribute("tabindex", "-1");
});

test("in a dialog that scrolls as a whole, Page Down moves it from a button or a field", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 360 });
  await page.goto("/tried/index.html?empty");
  const text = `Home: screen, 390 x 360
  Open: button "Open"
  Ask: 320 wide, over Home, middle
    Heading: title "Long dialog"
    First: button "First"
    Topic: field "Subject"
    Story: field "Story", up to 4 lines
    Block 1: 300 high
    Block 2: 300 high
    Done: button "Done"

Open -> Ask: opens
Done -> Ask: closes
`;
  await page.evaluate((drawnText) => {
    (window as unknown as { tried: TriedLab }).tried.play(drawnText, "Home", [390, 360]);
  }, text);
  await page.getByRole("button", { name: "Open" }).click();
  const view = page.locator("dialog[open] .w");
  await expect(page.getByRole("button", { name: "First" })).toBeFocused();
  await page.keyboard.press("PageDown");
  await expect.poll(() => view.evaluate(({ scrollTop }) => scrollTop)).toBeGreaterThan(100);
  // The browser itself does that, and takes its time.
  await stops(view);
  // From both kinds of fields it's one page, whether a browser moves something for them by itself or not.
  const one = await pageOf(view);
  for (const name of ["Subject", "Story"]) {
    await view.evaluate((el) => {
      el.scrollTop = 0;
    });
    await page.getByRole("textbox", { name }).focus();
    // With its next picture, Firefox still brings a field into sight that has just got the focus.
    await drawn(page);
    await page.keyboard.press("PageDown");
    await expect.poll(() => topOf(page, view), name).toBeCloseTo(one, 0);
    // Longer than a list can be on its way. Before that, the next key would count from where this one leads.
    await nothingFor(page, 600);
    expect(await topOf(page, view), name).toBeCloseTo(one, 0);
  }
});
