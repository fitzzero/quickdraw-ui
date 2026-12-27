// The chat page, used like a person uses it: by what the things on it are called. All of it once with the
// engine and once without, because nobody should notice who draws.
import { type CDPSession, expect, type Locator, type Page, test } from "playwright/test";
import { expectSame } from "./pictures";

const PHONE = { width: 390, height: 844 };
const button = (page: Page, name: string): Locator =>
  page.getByRole("button", { name, exact: true });
const draft = (page: Page): Locator => page.getByRole("textbox", { name: "Write a message" });
const dialog = (page: Page): Locator => page.getByRole("dialog", { name: "Ask" });
const topic = (page: Page): Locator => dialog(page).getByRole("textbox", { name: "Chat title" });
const chats = (page: Page): Locator => page.getByRole("listitem");
/** Whoever is online says so as well, for whoever can't see the dot. */
const chat = (page: Page, name: string): Locator =>
  page.getByRole("button", { name: new RegExp(`^${name}`) });
/** The name of a chat, by its place in the list. */
const says = (page: Page, at: number): Promise<string> => chats(page).nth(at).innerText();

/** `every` is how often somebody comes online or goes, in milliseconds. */
async function openChats(page: Page, { isPlain = false, every = 0 } = {}): Promise<void> {
  await page.goto(`/chats/index.html?every=${every}${isPlain ? "&plain" : ""}`);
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

// How rows glide to their places is what glide.spec.ts is about.
test.use({ viewport: PHONE, contextOptions: { reducedMotion: "reduce" } });
test.beforeEach(({ page }) => {
  // While somebody develops, the page says in the console what is wrong with it. Here, that counts.
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  page.on("console", (message) => expect.soft(message.text()).not.toMatch(/^Chats/));
});

/** A test that runs twice: once the engine draws the page, and once the browser does. */
function always(name: string, use: (page: Page) => Promise<void>): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({ page }) => {
      await openChats(page, { isPlain });
      await use(page);
    });
  }
}

always("New asks for a title, and Create makes the chat", async (page) => {
  await button(page, "New").click();
  await expect(topic(page)).toBeFocused();
  await expect(button(page, "Create")).toBeDisabled();
  await page.keyboard.type("Team lunch");
  await button(page, "Create").click();
  await expect(dialog(page)).toBeHidden();
  expect(await says(page, 0)).toBe("Team lunch");
  expect(await says(page, 1)).toBe("Ada");
  // Safari gives no focus to a button that somebody clicks. It comes back to it all the same.
  await expect(button(page, "New")).toBeFocused();
});

always("Escape, or a press beside it, closes the dialog and makes nothing", async (page) => {
  await button(page, "New").click();
  await page.keyboard.type("Never mind");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(button(page, "New")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(topic(page)).toBeFocused();
  await expect(topic(page)).toHaveValue("");
  // On the dialog itself, a press closes nothing. Beside it, on the way up, it's no press either.
  const { x, y, width } = (await topic(page).boundingBox()) ?? { x: 0, y: 0, width: 0 };
  await page.mouse.click(x + width / 2, y - 10);
  await page.mouse.move(x + 20, y + 10);
  await page.mouse.down();
  await page.mouse.move(195, 760);
  await page.mouse.up();
  await expect(dialog(page)).toBeVisible();
  await page.mouse.click(195, 760);
  await expect(dialog(page)).toBeHidden();
  await expect(button(page, "New")).toBeFocused();
  expect(await says(page, 0)).toBe("Ada");
});

always("Enter sends what somebody typed, and the field is there for the next one", async (page) => {
  await draft(page).click();
  await page.keyboard.type("Hello there");
  await page.keyboard.press("Enter");
  expect(await says(page, 0)).toBe("Hello there");
  await expect(draft(page)).toHaveValue("");
  await expect(draft(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(chats(page)).toHaveCount(21);
});

always("a press on a chat puts it first, and the focus goes along", async (page) => {
  await chat(page, "Dan").click();
  expect(await says(page, 0)).toMatch(/^Dan/);
  await expect(chat(page, "Dan")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(chat(page, "Ada")).toBeFocused();
  await page.keyboard.press("End");
  await expect(chat(page, "Tilda")).toBeFocused();
  await expect(chat(page, "Tilda")).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  expect(await says(page, 0)).toMatch(/^Sami/);
  await page.keyboard.press("Home");
  await expect(chat(page, "Sami")).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  expect(await says(page, 0)).toMatch(/^Dan/);
});

always("nobody can reach what is below a dialog", async (page) => {
  await button(page, "New").click();
  await topic(page).fill("Bakery");
  for (const key of ["Tab", "Tab", "Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    await expect(page.locator("#app :focus:not(dialog *)")).toHaveCount(0);
  }
  for (const below of [button(page, "New"), draft(page), chat(page, "Ada")]) {
    await below.evaluate((element: HTMLElement) => element.focus());
    await expect(below).not.toBeFocused();
  }
  await topic(page).press("Escape");
  await draft(page).focus();
  await expect(draft(page)).toBeFocused();
});

always("words can be marked, copied and found", async (page) => {
  await page.evaluate(() => {
    const [, one, , other] = document.querySelectorAll("[role=listitem]");
    getSelection()?.setBaseAndExtent(one as Node, 0, other as Node, 1);
    document.body.insertAdjacentHTML("beforeend", "<textarea id=paste></textarea>");
  });
  await page.keyboard.press("ControlOrMeta+c");
  await page.locator("#paste").focus();
  await page.keyboard.press("ControlOrMeta+v");
  const pasted = await page.locator("#paste").inputValue();
  expect(pasted.trim().split("\n")).toEqual([
    "Ben · Lost and found 🧦",
    "Cleo · صباح الخير",
    "Dan · 雨の音",
  ]);
  // As with the browser's own search, which no test can open.
  const found = await page.evaluate(() => {
    document.getElementById("paste")?.remove();
    getSelection()?.removeAllRanges();
    const isFound = (window as unknown as { find: (words: string) => boolean }).find("Harbour");
    return isFound && getSelection()?.anchorNode?.parentElement?.closest(".r")?.textContent;
  });
  expect(found).toBe("Finn · Harbour picnic on Sunday");
});

always("whoever marks words in a chat doesn't press it", async (page) => {
  const { x = 0, y = 0, height = 0 } = (await page.getByText("Ella, Uma").boundingBox()) ?? {};
  await page.mouse.move(x + 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + 120, y + height / 2, { steps: 4 });
  await page.mouse.up();
  expect(await page.evaluate(() => String(getSelection()))).toMatch(/^Ella, Uma/);
  expect(await says(page, 0)).toBe("Ada");
});

test("both draw the same after the same presses", async ({ page, context }, info) => {
  const other = await context.newPage();
  await openChats(page);
  await openChats(other, { isPlain: true });
  const use = async (then: (one: Page) => Promise<void>): Promise<void> => {
    for (const one of [page, other]) {
      await one.bringToFront();
      await then(one);
    }
    await page.bringToFront();
    await drawn(page);
    const engine = await page.screenshot({ caret: "hide" });
    await other.bringToFront();
    const html = await other.screenshot({ caret: "hide" });
    // In Safari's engine on Linux, a Japanese letter stands half a pixel further.
    await expectSame(page, info, { html, engine }, { close: 130 });
  };
  await use((one) => button(one, "New").click());
  await use((one) => one.keyboard.type("Bakery, open on Sunday"));
  await use((one) => button(one, "Create").click());
  await use((one) => chat(one, "Cleo").click());
  await use(async (one) => {
    await chat(one, "Bakery").hover();
    await one.mouse.down();
  });
  await use((one) => one.mouse.up());
  await use((one) => one.keyboard.press("End"));
  await use(async (one) => {
    await draft(one).fill("Hello");
    await draft(one).blur();
  });
  await use(async (one) => {
    await button(one, "New").click();
    await one.setViewportSize({ width: 320, height: 500 });
  });
});

test("everything is right before the event of a press is over", async ({ page }) => {
  await openChats(page);
  // An iPhone opens its keyboard only for a field that gets the focus while somebody presses.
  const now = await page.evaluate(() => {
    const called = (name: string): HTMLElement | undefined =>
      [...document.querySelectorAll<HTMLElement>("button")].find((one) => one.textContent === name);
    const seen: (string | null | undefined)[] = [];
    called("New")?.click();
    seen.push(document.activeElement?.getAttribute("aria-label"));
    const field = document.activeElement as HTMLInputElement;
    field.value = "Now";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    called("Create")?.click();
    seen.push(document.querySelector("[role=listitem]")?.textContent);
    seen.push(document.activeElement?.textContent);
    return seen;
  });
  expect(now).toEqual(["Chat title", "Now", "New"]);
});

test("a dialog stays in its place when the window changes while it's open", async ({ page }) => {
  await openChats(page);
  await page.setViewportSize({ width: 1000, height: 920 });
  await button(page, "New").click();
  for (const width of [1000, 720, 540, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const [app, box] = [await page.locator("#app").boundingBox(), await topic(page).boundingBox()];
    const middle = (one: typeof box): number => (one?.x ?? 0) + (one?.width ?? 0) / 2;
    expect(middle(box)).toBeCloseTo(middle(app), 0);
  }
});

test("the bar of a list doesn't shine through a dialog", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Safari's engine on Linux has no colors for that");
  await openChats(page);
  const color = (): Promise<string> =>
    page.locator(".v").evaluate((list) => getComputedStyle(list).scrollbarColor);
  const before = await color();
  await button(page, "New").click();
  expect(await color()).toBe("rgba(0, 0, 0, 0) rgba(0, 0, 0, 0)");
  await page.keyboard.press("Escape");
  expect(await color()).toBe(before);
});

test("a screen reader finds everything by its name", async ({ page }) => {
  await openChats(page);
  await expect(page.locator("#app")).toMatchAriaSnapshot(`
    - main:
      - heading "Your chats" [level=1]
      - button "New"
      - group "List":
        - list "Chat":
          - listitem:
            - button "Ada Online"
          - listitem:
            - button "Ben · Lost and found 🧦"
      - textbox "Write a message"
  `);
  await button(page, "New").click();
  await expect(page.locator("#app")).toMatchAriaSnapshot(`
    - main:
      - dialog "Ask":
        - textbox "Chat title"
        - button "Create" [disabled]
  `);
});

test("somebody comes online, and both the page and the picture show it", async ({ page }) => {
  await openChats(page, { every: 100 });
  const online = page.getByRole("img", { name: "Online", includeHidden: true });
  const now = (): Promise<string> =>
    online.evaluateAll((all) => all.map((one) => (one.checkVisibility() ? 1 : 0)).join(""));
  const before = await now();
  const picture = await page.screenshot();
  await expect.poll(now).not.toBe(before);
  await expect.poll(async () => (await page.screenshot()).equals(picture)).toBe(false);
});

test("a word that is put together out of several keys is left alone", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test do that");
  await openChats(page);
  await draft(page).click();
  const keys: CDPSession = await context.newCDPSession(page);
  const compose = (text: string): Promise<unknown> =>
    keys.send("Input.imeSetComposition", {
      ...{ text, selectionStart: text.length, selectionEnd: text.length },
    });
  await compose("に");
  await compose("にほん");
  await expect(draft(page)).toHaveValue("にほん");
  await keys.send("Input.insertText", { text: "日本" });
  await expect(draft(page)).toHaveValue("日本");
  await page.keyboard.press("Enter");
  expect(await says(page, 0)).toBe("日本");
});

test("Enter sends nothing while it only picks a word", async ({ page }) => {
  await openChats(page);
  await draft(page).fill("日本");
  // Safari says it with the number alone.
  for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
    await draft(page).evaluate((field, more) => {
      const event = { key: "Enter", bubbles: true, cancelable: true, ...more };
      field.dispatchEvent(new KeyboardEvent("keydown", event));
    }, init);
  }
  await expect(draft(page)).toHaveValue("日本");
  await expect(chats(page)).toHaveCount(20);
});
