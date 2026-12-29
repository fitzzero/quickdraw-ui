// What a page can do that the chat page doesn't need: lists in a list, a button in a row that can be
// pressed itself, a menu, a toggle, and a field that takes nothing but digits.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { Playing } from "#web/playing";
import type { Setter, State } from "../demo/team/main";
import { expectSame } from "./pictures";

/** What the page hands out for tests. */
interface Hatch {
  readonly set: Setter<State>;
  readonly playing: Playing;
}
const button = (page: Page, name: string): Locator =>
  page.getByRole("button", { name, exact: true });
const code = (page: Page): Locator => page.getByRole("textbox", { name: "Code" });
const row = (page: Page, name: string): Locator =>
  page.locator("[data-press]", { hasText: new RegExp(`^${name}`) });
const remove = (page: Page, name: string): Locator =>
  row(page, name).getByRole("button", { name: "Remove" });
const says = async (page: Page, words: string): Promise<void> => {
  await expect(page.getByText(words, { exact: true })).toBeVisible();
};
const list = (page: Page): Promise<readonly string[]> =>
  page.locator("[data-press]").evaluateAll((all) => all.map((one) => one.textContent ?? ""));

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => {
  await page.goto("/team/index.html");
  await expect(page.locator("canvas")).toBeVisible();
});

test("a press belongs to the innermost thing, and knows what is true by now", async ({ page }) => {
  await code(page).fill("7");
  await row(page, "Cleo").click({ position: { x: 20, y: 20 } });
  // No row has run since the code was typed. Its function is a new one all the same.
  await says(page, "Hello Cleo 7");
  await remove(page, "Cleo").click();
  await says(page, "Without Cleo 7");
  expect(await list(page)).toEqual(["AdaRemove", "BenRemove", "DanRemove", "EllaRemove"]);
  await row(page, "Ella").focus();
  await page.keyboard.press("Enter");
  await says(page, "Hello Ella 7");
});

test("the focus goes on to the next row when its own is gone", async ({ page }) => {
  await remove(page, "Ada").focus();
  await page.keyboard.press("Enter");
  await expect(remove(page, "Ben")).toBeFocused();
  await remove(page, "Cleo").focus();
  await page.keyboard.press("Enter");
  // It was the last one, so the one before it gets the focus.
  await expect(remove(page, "Ben")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("group", { name: "Groups" })).toBeFocused();
});

test("Tab goes to one row of each list", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Elsewhere, Tab leaves out buttons");
  await code(page).focus();
  const seen: string[] = [];
  for (let press = 0; press < 7; press++) {
    await page.keyboard.press("Tab");
    seen.push(await page.locator(":focus").evaluate((one: HTMLElement) => one.innerText.trim()));
  }
  const [ada, rest] = ["Ada\nRemove", "Remove"];
  expect(seen).toEqual(["Quiet", ada, rest, rest, rest, "Dan\nRemove", rest]);
});

test("a toggle turns, and says so", async ({ page }, info) => {
  const quiet = page.getByRole("switch", { name: "Quiet" });
  await expect(quiet).not.toBeChecked();
  const before = await page.screenshot();
  await quiet.click();
  await expect(quiet).toBeChecked();
  await quiet.blur();
  await page.mouse.move(1, 1);
  await expect.poll(async () => (await page.screenshot()).equals(before)).toBe(false);
  const engine = await page.screenshot();
  await page.evaluate(() => (window as unknown as Hatch).playing.setPlain(true));
  await expectSame(page, info, { html: await page.screenshot(), engine });
});

test("a field shows what the state says, and the cursor stays where it was", async ({ page }) => {
  await code(page).focus();
  await page.keyboard.type("1a2b3");
  await expect(code(page)).toHaveValue("123");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.type("x4");
  await expect(code(page)).toHaveValue("1243");
  const cursor = await code(page).evaluate((field: HTMLInputElement) => field.selectionStart);
  expect(cursor).toBe(3);
});

test("nothing that somebody does gets lost when something else comes in right before", async ({
  page,
}) => {
  await code(page).focus();
  await page.keyboard.type("12");
  await code(page).evaluate((field: HTMLInputElement) => {
    // All of this comes before the next picture.
    (window as unknown as Hatch).set(() => ({ said: "News" }));
    field.setRangeText("3", 1, 1, "end");
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
  await says(page, "News");
  await expect(code(page)).toHaveValue("132");
  const cursor = await code(page).evaluate((field: HTMLInputElement) => field.selectionStart);
  expect(cursor).toBe(2);
  // Whoever sees that it's off, wants to turn it on.
  const quiet = page.getByRole("switch", { name: "Quiet" });
  await quiet.evaluate((element: HTMLElement) => {
    (window as unknown as Hatch).set(() => ({ isQuiet: true }));
    element.click();
  });
  await expect(quiet).toBeChecked();
});

test("a word that is put together stays, although the field takes nothing of it", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test do that");
  await code(page).click();
  const keys = await context.newCDPSession(page);
  await keys.send("Input.imeSetComposition", { text: "いち", selectionStart: 2, selectionEnd: 2 });
  await page.waitForTimeout(100);
  await expect(code(page)).toHaveValue("いち");
  // Now somebody picks what was meant.
  await keys.send("Input.insertText", { text: "1" });
  await expect(code(page)).toHaveValue("1");
});

test("a menu closes by Escape, by its button, and by a press beside it", async ({ page }) => {
  const menu = button(page, "Rename");
  const open = async (): Promise<void> => {
    await button(page, "Menu").click();
    await expect(menu).toBeVisible();
  };
  await open();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await open();
  await button(page, "Menu").click();
  await expect(menu).toBeHidden();
  await open();
  // Something in it doesn't have to close it.
  await button(page, "Leave").click();
  await expect(menu).toBeVisible();
  await page.mouse.click(200, 700);
  await expect(menu).toBeHidden();
  await open();
  // A press on something else closes it and does what it always does.
  await row(page, "Ella").click({ position: { x: 20, y: 20 } });
  await expect(menu).toBeHidden();
  await says(page, "Hello Ella ");
});

test("a dialog on top of another one gives the focus back to that", async ({ page }) => {
  const [rules, print] = [
    page.getByRole("dialog", { name: "The rules" }),
    page.getByRole("dialog", { name: "Fine print" }),
  ];
  const open = async (): Promise<void> => {
    await button(page, "Rules").press("Enter");
    await expect(button(page, "More")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(button(page, "Agree")).toBeFocused();
  };
  await open();
  await page.keyboard.press("Escape");
  await expect(print).toBeHidden();
  await expect(button(page, "More")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(rules).toBeHidden();
  await expect(button(page, "Rules")).toBeFocused();
  // Both go at once. What opened the second one is gone as well, so it's what opened the first.
  await open();
  await page.keyboard.press("Enter");
  await expect(rules).toBeHidden();
  await expect(button(page, "Rules")).toBeFocused();
});

test("a toast leaves the page as it is, and one can press it over a dialog", async ({
  page,
}, info) => {
  const upper = (): Promise<Buffer> =>
    page.screenshot({ caret: "hide", clip: { x: 0, y: 0, width: 390, height: 300 } });
  await code(page).focus();
  const before = await upper();
  await page.evaluate(() => (window as unknown as Hatch).set(() => ({ isToast: true })));
  await expect(button(page, "Undo")).toBeVisible();
  // It takes neither the focus nor the light away.
  await expect(code(page)).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectSame(page, info, { html: before, engine: await upper() });
  await row(page, "Ella").click({ position: { x: 20, y: 20 } });
  await says(page, "Hello Ella ");
  // It's written after the dialog, so it lies over it. A press on it isn't one beside the dialog.
  await button(page, "Rules").press("Enter");
  await expect(button(page, "More")).toBeFocused();
  await button(page, "Undo").click();
  await expect(button(page, "Undo")).toBeHidden();
  await expect(page.getByRole("dialog", { name: "The rules" })).toBeVisible();
  await page.mouse.click(200, 60);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await says(page, "Undone");
});

test("an item that nobody expected costs its own row, and not the page", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  await page.evaluate(() => {
    const people = ["Ada", "Nobody", "Zoe"].map((id) => ({ id, group: "Kitchen" }));
    (window as unknown as Hatch).set(() => ({ groups: [{ id: "Kitchen", people }] }));
  });
  await expect.poll(() => list(page)).toEqual(["AdaRemove", "ZoeRemove"]);
  await row(page, "Zoe").click({ position: { x: 20, y: 20 } });
  await says(page, "Hello Zoe ");
  expect(errors).toEqual(["Nobody can't be shown"]);
});

test("a page that's closed doesn't change anymore", async ({ page }) => {
  await page.evaluate(() => {
    const { playing, set } = window as unknown as Hatch;
    playing.close();
    set(() => ({ said: "Too late" }));
  });
  await button(page, "Menu").click();
  await row(page, "Ella").click({ position: { x: 20, y: 20 } });
  await says(page, "Nothing yet");
  await expect(button(page, "Rename")).toBeHidden();
});

test("the back button of a phone closes what is on top", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome tells a page about it");
  // No test can press that button, so this one asks in its place.
  await page.addInitScript(() => {
    const { CloseWatcher: Real } = window as unknown as { CloseWatcher: new () => EventTarget };
    class Watcher extends Real {
      constructor() {
        super();
        Object.assign(window, { back: this });
      }
    }
    Object.assign(window, { CloseWatcher: Watcher });
  });
  await page.reload();
  const back = (): Promise<void> =>
    page.evaluate(() => {
      (window as unknown as { back: { requestClose: () => void } }).back.requestClose();
    });
  for (let time = 0; time < 2; time++) {
    await button(page, "Menu").click();
    await expect(button(page, "Rename")).toBeVisible();
    await back();
    await expect(button(page, "Rename")).toBeHidden();
  }
});
