// The room that a page gets while somebody tries it. Windows come in all sizes, and a drawing has only one.
import { expect, type Locator, type Page, test } from "playwright/test";
import { readText } from "#bones/text";
import type { TriedLab } from "../demo/tried/main";
import { appInRows } from "./app";
import { WINDOWS } from "./trying";

test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: WINDOWS.phone });

const FORM = `Form: screen, 390 x 844
  Title: title "Where to?"
  Map: picture, 300 high
  Street: field "Street"
  Town: field "Town"
  Notes: 180 high
  Send: button "Send it"
  Sure: over Form, middle, 320 wide
    Really: title "Is that right?"
    Plan: picture, 420 high
    Yes: button "Yes"
    No: button "No"

Send -> Sure: opens
No -> Sure: closes
`;
const CHAT = `Chat: screen, 390 x 844
  Head: row, 60 high
    Who: title "Ada", rest
  Body: rest
    One: 300 high
    Two: 300 high
    More: button "Older ones"
  Write: row, 64 high
    Say: field "Write a message", rest
    Send: button "Send"
`;
const MAIL = `Mail: screen, 1280 x 800
  Side: 260 wide
    Inbox: button "Inbox"
    Open: over Mail, middle
      Letter: title "The boat leaves at nine"

Inbox -> Open: opens
`;

/** Tries this page, without a board. */
async function open(page: Page, text: string, name: string, isLast = false): Promise<void> {
  if (!page.url().includes("tried")) {
    await page.goto("/tried/index.html?empty");
  }
  await page.evaluate(
    ([all, at, hasNoWay]) => {
      const { tried } = window as unknown as { tried: TriedLab };
      tried.open(all, at, hasNoWay ? { onLeave: undefined } : {});
    },
    [text, name, isLast] as const,
  );
}
/** Somebody else changes the drawing. */
const draw = async (page: Page, lines: string): Promise<void> => {
  const answer = await page.evaluate(
    (all) => (window as unknown as { tried: TriedLab }).tried.draw(all),
    lines,
  );
  expect(answer).toEqual([[], true]);
};
const button = (page: Page, name: string): Locator =>
  page.getByRole("button", { name, exact: true });
/** Where the page is in the window. */
const roomOf = async (page: Page): Promise<readonly number[]> => {
  const { x, y, width, height } = (await page.locator(".frame > .qd").boundingBox()) ?? {
    ...{ x: 0, y: 0, width: 0, height: 0 },
  };
  return [x, y, width, height].map(Math.round);
};

test("what doesn't fit into a low window scrolls, although nobody has drawn that", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 520 });
  await open(page, FORM, "Form");
  await expect(button(page, "Send it")).not.toBeInViewport();
  await page.mouse.move(200, 300);
  await page.mouse.wheel(0, 900);
  await expect(button(page, "Send it")).toBeInViewport({ ratio: 1 });
  await button(page, "Send it").click();
  // The dialog is higher than the window as well. One begins at its title, and gets to its last button.
  await expect(page.getByRole("heading", { name: "Is that right?" })).toBeInViewport({ ratio: 1 });
  await expect(button(page, "No")).not.toBeInViewport({ ratio: 0.9 });
  await page.mouse.move(200, 300);
  await page.mouse.wheel(0, 900);
  await expect(button(page, "No")).toBeInViewport({ ratio: 1 });
  await button(page, "No").click();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("only what takes the rest scrolls, and what is above and below it stays", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 520 });
  await open(page, CHAT, "Chat");
  const [who, send] = [page.getByRole("heading", { name: "Ada" }), button(page, "Send")];
  const places = (): Promise<unknown> => Promise.all([who, send].map((one) => one.boundingBox()));
  const before = await places();
  await page.mouse.move(200, 250);
  await page.mouse.wheel(0, 900);
  await expect(button(page, "Older ones")).toBeInViewport({ ratio: 1 });
  expect(await places()).toEqual(before);
  // Whoever types still sees that when the window gets lower, as it does for the keyboard of some phones.
  const field = page.getByRole("textbox", { name: "Write a message" });
  await field.click();
  await page.keyboard.type("On my");
  await page.setViewportSize({ width: 390, height: 300 });
  await expect(field).toBeInViewport({ ratio: 1 });
  await page.keyboard.type(" way");
  await expect(field).toHaveValue("On my way");
});

test("whoever types still sees the field when somebody else puts something large above it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 520 });
  await open(page, `Form: screen, 390 x 844\n  Street: field "Street"\n`, "Form");
  const field = page.getByRole("textbox", { name: "Street" });
  await field.click();
  await page.keyboard.type("Main Str");
  await draw(page, "add Form.Map: picture, 700 high, before Street");
  await expect(field).toBeInViewport({ ratio: 1 });
  await page.keyboard.type("eet");
  await expect(field).toHaveValue("Main Street");
});

test("a field that grows gets its room, and one still sees where one types", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 440 });
  const talk = `Talk: screen, 390 x 844
  Who: title "Ada", 160 high
  Said: 140 high
  Write: row
    Say: field "Write a message", rest, up to 5 lines
    Send: button "Send", bottom
`;
  // Without a board around it, some keys are for the page that it's in, but none of those that one types.
  await open(page, talk, "Talk", true);
  await page.evaluate(() => {
    window.addEventListener("keydown", ({ key }) => {
      document.title = `Heard ${key}`;
    });
  });
  // With one line, everything has its room.
  await expect(page.locator(".frame .v")).toHaveCount(0);
  const [field, send] = [page.getByRole("textbox"), button(page, "Send")];
  await field.click();
  for (const line of ["One", "Two", "Three", "Four", "Five", "Six"]) {
    await page.keyboard.type(line);
    await expect(send).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Enter");
  }
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("One\nTwo\nThree\nFour\nFive\nSix\n");
  await expect(page).not.toHaveTitle(/Heard/);
  // And one still gets to the beginning of the page.
  await page.mouse.move(200, 100);
  await page.mouse.wheel(0, -900);
  await expect(page.getByRole("heading", { name: "Ada" })).toBeInViewport({ ratio: 1 });
});

test("a page gets as high as what is in it, as long as the window has room for that", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 1100 });
  const more = FORM.replace("180 high", "420 high");
  await open(page, more, "Form");
  await expect(button(page, "Send it")).toBeInViewport({ ratio: 1 });
  const [x, y, wide, high = 0] = await roomOf(page);
  expect([x, wide]).toEqual([255, 390]);
  expect(high).toBeGreaterThan(900);
  expect(y).toBe(Math.floor((1100 - high) / 2));
  await expect(page.locator(".frame .v")).toHaveCount(0);
  // Something without a height of its own is only as high as that. It isn't a screen, and nobody cuts it off.
  await open(page, `Card: 300 wide\n  Name: title "Tea"\n  Buy: button "Buy"\n`, "Card");
  await expect(button(page, "Buy")).toBeInViewport({ ratio: 1 });
  expect((await roomOf(page))[3]).toBeLessThan(200);
  await expect(page.locator(".frame .v")).toHaveCount(0);
});

test("a page for a desk is on a phone as a whole, and one can press what is on it", async ({
  page,
}) => {
  await open(page, MAIL, "Mail");
  expect(await roomOf(page)).toEqual([0, 268, 390, 244]);
  await button(page, "Inbox").click();
  await expect(page.getByRole("heading", { name: "The boat leaves at nine" })).toBeVisible();
  // On a desk it's as large as it was drawn, and in a window that is a bit smaller it gets less room.
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => roomOf(page)).toEqual([80, 50, 1280, 800]);
  await page.setViewportSize({ width: 1024, height: 700 });
  await expect.poll(() => roomOf(page)).toEqual([0, 0, 1024, 700]);
  await expect(page.getByRole("heading", { name: "The boat leaves at nine" })).toBeVisible();
});

test("a phone that lies on its side is still a phone", async ({ browser, browserName }) => {
  test.skip(browserName === "firefox", "It can't be a phone in a test");
  const context = await browser.newContext({
    ...{ isMobile: true, hasTouch: true, viewport: { width: 780, height: 390 } },
  });
  const page = await context.newPage();
  await open(page, CHAT, "Chat");
  expect(await roomOf(page)).toEqual([0, 0, 780, 390]);
  await context.close();
});

test("one can push the small button along the edge when it lies over something", async ({
  page,
}) => {
  await open(page, CHAT, "Chat");
  const back = button(page, "Back to the drawing");
  const middle = async (): Promise<readonly [x: number, y: number]> => {
    const { x = 0, y = 0, width = 0, height = 0 } = (await back.boundingBox()) ?? {};
    return [x + width / 2, y + height / 2];
  };
  const push = async (down: number, across = 0): Promise<void> => {
    const [left, top] = await middle();
    await page.mouse.move(left, top);
    await page.mouse.down();
    await page.mouse.move(left + across, top + down, { steps: 4 });
    await page.mouse.up();
  };
  const [x, y] = await middle();
  await push(-150, -40);
  // It only goes up and down, and that wasn't a press.
  expect(await middle()).toEqual([x, y - 150]);
  await expect(page.getByRole("main")).toBeVisible();
  // Up to the end of the edge, and no further.
  await push(151 - y);
  const [, top] = await middle();
  expect(top).toBeLessThan(40);
  await expect(back).toBeInViewport({ ratio: 1 });
  // When words of the page are selected, a browser would rather drag those.
  await page.mouse.move(300, 500);
  await page.mouse.down();
  await page.mouse.move(30, 20, { steps: 4 });
  await page.mouse.up();
  await push(200);
  expect(await middle()).toEqual([x, top + 200]);
  // A mouse that holds down nothing pushes nothing, also when nobody has heard that it went up.
  await page.evaluate(() => {
    const swallow = (event: Event): void => event.stopImmediatePropagation();
    window.addEventListener("pointerup", swallow, { capture: true, once: true });
  });
  await push(100);
  await page.mouse.move(x, top + 312, { steps: 3 });
  expect(await middle()).toEqual([x, top + 300]);
});

test("after a push with a finger, a key still presses that button", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test do that");
  await open(page, CHAT, "Chat");
  const back = button(page, "Back to the drawing");
  const { x = 0, y = 0 } = (await back.boundingBox()) ?? {};
  const hand = await page.context().newCDPSession(page);
  const touch = async (
    type: "touchStart" | "touchMove" | "touchEnd",
    ...all: readonly { readonly x: number; readonly y: number }[]
  ): Promise<void> => {
    await hand.send("Input.dispatchTouchEvent", { type, touchPoints: [...all] });
  };
  await touch("touchStart", { x: x + 17, y: y + 20 });
  await touch("touchMove", { x: x + 17, y: y - 30 });
  await touch("touchMove", { x: x + 17, y: y - 80 });
  await touch("touchEnd");
  expect((await back.boundingBox())?.y).toBe(y - 100);
  await back.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toHaveCount(0);
});

test("where nobody can go back to, there is no button for that", async ({ page }) => {
  await open(page, CHAT, "Chat", true);
  await expect(button(page, "Send")).toBeVisible();
  await expect(button(page, "Back to the drawing")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(button(page, "Send")).toBeVisible();
});

test("while nothing happens on the page, nothing runs", async ({ page }) => {
  await page.addInitScript(() => {
    let asked = 0;
    const ask = window.requestAnimationFrame;
    window.requestAnimationFrame = (step) => {
      asked++;
      return ask.call(window, step);
    };
    Object.assign(window, { asked: () => asked });
  });
  await open(page, CHAT, "Chat");
  await expect(page.locator(".frame canvas")).toBeVisible();
  const asked = (): Promise<number> =>
    page.evaluate(() => (window as unknown as { asked: () => number }).asked());
  await page.waitForTimeout(400);
  const before = await asked();
  await page.waitForTimeout(600);
  expect(await asked()).toBe(before);
});

for (const [where, viewport] of Object.entries(WINDOWS)) {
  test(`every page of a whole app works, on a ${where}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error.stack ?? error)));
    const { text } = appInRows();
    const { boxes } = readText(text).tree;
    const pages = boxes.filter(({ kind }) => kind === "screen").map(({ name }) => name);
    expect(pages.length).toBeGreaterThan(25);
    for (const name of pages) {
      await open(page, text, name);
      const went = await page.evaluate(pressAll);
      expect(errors, `${name}, over ${went.join(", ")}`).toEqual([]);
    }
  });
}
/** Presses whatever there is on the page, one after the other, wherever that leads. Says which pages those were. */
function pressAll(): readonly string[] {
  const { tried } = window as unknown as { tried: TriedLab };
  const root = document.querySelector("#page")?.firstElementChild?.shadowRoot;
  const went: string[] = [];
  for (let k = 0; k < 24; k++) {
    const all = [...(root?.querySelectorAll(".qd :is(button, a, [data-press], input)") ?? [])];
    const there = all.filter((one) => one.checkVisibility() && !one.closest("[inert]"));
    const one = there[(k * 7) % Math.max(1, there.length)];
    if (one instanceof HTMLInputElement) {
      one.value = "Ada";
      one.dispatchEvent(new Event("input", { bubbles: true }));
      one.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    } else if (one instanceof HTMLElement) {
      one.click();
    }
    const at = tried.at() ?? "";
    if (went.at(-1) !== at) {
      went.push(at);
    }
  }
  return went;
}
