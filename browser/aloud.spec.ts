// Whoever can't see a page hears what comes by itself: a note such as "Message sent", and what others write in a chat. An app
// writes nothing for that.
import { expect, type Page, test } from "playwright/test";
import { openTrees, place } from "./aloud";
import type { App, Line, State } from "./aloud-app";
import { costs, countIn, NOTHING, PICTURE, rests } from "./counts";
import { runApp } from "./run-app";
import { button, draft, messages, openTalk, type Talk, write } from "./talk";
import { focus, nothingFor, PATIENT } from "./waits";

type Shown = Window & { app: App; said: readonly string[] };
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(to), change);
/** From now on, all that comes into that place is kept. */
const listen = (page: Page): Promise<void> =>
  place(page).evaluate((log) => {
    const all: string[] = [];
    Object.assign(window, { said: all });
    const watcher = new MutationObserver((changes) => {
      for (const { addedNodes } of changes) {
        all.push(...[...addedNodes].map(({ textContent }) => textContent ?? ""));
      }
    });
    watcher.observe(log, { childList: true });
  });
const said = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).said);
const reads = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.reads());
/** It says what comes as soon as it has been quiet for so long. */
const QUIET = 600;

/** Time only goes by when a test says so. So it knows for certain what somebody has heard by then. */
async function open(page: Page, before: Partial<State> = {}): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await openTrees(page);
  await page.clock.install();
  await runApp(page, "aloud-app.ts", [390, 600], true);
  await set(page, before);
  await page.evaluate(() => (window as unknown as Shown).app.play(true));
  await listen(page);
  await page.clock.pauseAt(Date.now() + 60_000);
}
/** What one has heard once it has been quiet again. */
async function heard(page: Page): Promise<readonly string[]> {
  await page.clock.runFor(QUIET);
  return await said(page);
}
const line = (id: Line["id"], says: string, name = ""): Line => ({ id, name, says });
async function add(page: Page, ...lines: readonly Line[]): Promise<void> {
  const { lines: before } = await page.evaluate(() => (window as unknown as Shown).app.state());
  await set(page, { lines: [...before, ...lines] });
}

test("a note that comes by itself is said once", async ({ page }) => {
  await open(page);
  // The place for it is there before anything comes. A screen reader hears nothing of one that has only come now.
  await expect(place(page)).toHaveCount(1);
  await expect(place(page)).toHaveAttribute("aria-live", "polite");
  await expect(place(page)).toBeEmpty();
  await set(page, { note: "Message sent" });
  expect(await heard(page)).toEqual(["Message sent, Undo"]);
  // Nothing about it is new.
  await set(page, { isOffline: false });
  await add(page, line(3, "Fine."));
  expect(await heard(page)).toEqual(["Message sent, Undo", "Fine."]);
  // It says something else, without going away before.
  await set(page, { note: "Message deleted" });
  expect(await heard(page)).toHaveLength(3);
  // It goes, and comes again.
  await set(page, { note: null });
  expect(await heard(page)).toHaveLength(3);
  await set(page, { note: "Message deleted" });
  expect((await heard(page)).slice(2)).toEqual(["Message deleted, Undo", "Message deleted, Undo"]);
  // Nobody finds an old one on the page.
  await expect(place(page)).toHaveText(/Message deleted/);
  await page.clock.runFor(10_000);
  await expect(place(page)).toBeEmpty();
});

test("nobody hears a note that is gone at once, or that only counts on", async ({ page }) => {
  await open(page);
  await set(page, { isOffline: true });
  await page.clock.runFor(100);
  await set(page, { isOffline: false });
  expect(await heard(page)).toEqual([]);
  for (const left of [9, 8, 7]) {
    await set(page, { note: `Trying again in ${left} s` });
    expect(await heard(page)).toEqual(["Trying again in 9 s, Undo"]);
  }
  for (const done of ["0.5 MB of 3 MB", "1 MB of 3 MB", "2.25 MB of 3 MB"]) {
    await set(page, { note: done });
    expect((await heard(page)).slice(1)).toEqual(["0.5 MB of 3 MB, Undo"]);
  }
  for (const count of ["999", "1,000", "1.000", "1\u202f001"]) {
    await set(page, { note: `${count} files` });
    expect((await heard(page)).slice(2)).toEqual(["999 files, Undo"]);
  }
});

test("a note that was there already says nothing, also on the next page", async ({ page }) => {
  await open(page, { isOffline: true });
  expect(await heard(page)).toEqual([]);
  await set(page, { on: "Tides" });
  await expect(page.locator("h1")).toHaveText("Tides");
  expect(await heard(page)).toEqual([]);
  // But one that comes along with a page is new.
  await set(page, { on: "Chat", note: "Saved" });
  expect(await heard(page)).toEqual(["Saved, Undo"]);
  await expect(place(page)).toHaveCount(1);
  await page.evaluate(() => (window as unknown as Shown).app.close());
  await expect(place(page)).toHaveCount(0);
});

test("one hears what others write, and only what is new", async ({ page }) => {
  await open(page);
  await add(page, line(3, "Me too!", "Ben"));
  expect(await heard(page)).toEqual(["Ben, Me too!"]);
  // Older ones come in above, and somebody writes at the same moment.
  const { lines } = await page.evaluate(() => (window as unknown as Shown).app.state());
  const older = [line(-1, "Hi", "Ada"), line(0, "Hello", "Ben")];
  await set(page, { lines: [...older, ...lines, line(4, "👍", "Cleo")] });
  expect((await heard(page)).slice(1)).toEqual(["Cleo, 👍"]);
  // Another chat has been loaded.
  await set(page, { lines: [line(21, "Lunch?", "Dan"), line(22, "Sure.", "Ella")] });
  expect(await heard(page)).toHaveLength(2);
});

test("nobody hears their own message, whenever it comes back, and by whatever id", async ({
  page,
}) => {
  await open(page);
  const field = page.getByRole("textbox", { name: "Write a message" });
  await field.fill("Good morning");
  await field.press("Enter");
  await expect(field).toHaveValue("");
  // The server has it only now.
  await page.clock.runFor(2000);
  await add(page, line("mine", "Good morning"));
  expect(await heard(page)).toEqual([]);
  const { lines } = await page.evaluate(() => (window as unknown as Shown).app.state());
  await set(page, { lines: lines.map((one) => (one.id === "mine" ? { ...one, id: 7 } : one)) });
  expect(await heard(page)).toEqual([]);
  // Somebody else says the same.
  await add(page, line(8, "Good morning", "Ada"));
  expect(await heard(page)).toEqual(["Ada, Good morning"]);
  // Two are on their way at the same time.
  for (const words of ["One", "Two"]) {
    await field.fill(words);
    await field.press("Enter");
    await expect(field).toHaveValue("");
  }
  await add(page, line(9, "One"));
  await add(page, line(10, "Two"), line(11, "Three", "Ben"));
  expect((await heard(page)).slice(1)).toEqual(["Ben, Three"]);
  // One types marks, and the message has none any more.
  await field.fill("**Low tide** at `13:20`");
  await field.press("Enter");
  await expect(field).toHaveValue("");
  const marked = { ...line(12, "**Low tide** at `13:20`"), hasMarks: true };
  await add(page, marked);
  await add(page, { ...marked, id: 13, name: "Cleo" });
  expect((await heard(page)).slice(2)).toEqual(["Cleo, Low tide at 13:20"]);
});

test("nobody hears their own message that comes back while its words still stand in the field", async ({
  page,
}) => {
  await open(page, { isSlow: true });
  const field = page.getByRole("textbox", { name: "Write a message" });
  await field.fill("Yes");
  await field.press("Enter");
  await add(page, line(3, "Yes"));
  expect(await heard(page)).toEqual([]);
  await set(page, { draft: "" });
  expect(await heard(page)).toEqual([]);
  await add(page, line(4, "Yes", "Ada"));
  expect(await heard(page)).toEqual(["Ada, Yes"]);
});

test("one hears whoever says the very words that one is about to send, and still not oneself", async ({
  page,
}) => {
  await open(page, { isSlow: true });
  const field = page.getByRole("textbox", { name: "Write a message" });
  // They have pressed nothing yet.
  await field.fill("Yes");
  await add(page, line(3, "Yes", "Ada"));
  expect(await heard(page)).toEqual(["Ada, Yes"]);
  // Somebody else is quicker. One only knows that when one's own comes.
  await field.press("Enter");
  await add(page, line(4, "Yes", "Ben"));
  expect(await heard(page)).toHaveLength(1);
  const { lines } = await page.evaluate(() => (window as unknown as Shown).app.state());
  await set(page, { draft: "", lines: [...lines, line(5, "Yes")] });
  expect((await heard(page)).slice(1)).toEqual(["Ben, Yes"]);
  // Or when one writes on: then nothing has been sent.
  await field.fill("No");
  await field.press("Enter");
  await add(page, line(6, "No", "Cleo"));
  expect(await heard(page)).toHaveLength(2);
  await field.pressSequentially("body");
  expect((await heard(page)).slice(2)).toEqual(["Cleo, No"]);
});

test("one hears a unit as soon as a number stands beside it", async ({ page }) => {
  await open(page, { on: "Tides", moon: "?" });
  const unit = page.locator(".qd p", { hasText: "%" });
  await expect(unit).toHaveAttribute("aria-hidden", "true");
  await set(page, { moon: "87" });
  await expect(unit).not.toHaveAttribute("aria-hidden");
  await set(page, { moon: "?" });
  await expect(unit).toHaveAttribute("aria-hidden", "true");
});

test("one hears a message that is still being written as a whole, and then what is added to it", async ({
  page,
}) => {
  await open(page);
  const { lines } = await page.evaluate(() => (window as unknown as Shown).app.state());
  const writes = async (says: string): Promise<void> => {
    await set(page, { lines: [...lines, line(3, says, "Ada's agent")] });
    await page.clock.runFor(200);
  };
  for (const says of ["", "Low", "Low tide is", "Low tide is at 13:20."]) {
    await writes(says);
  }
  expect(await heard(page)).toEqual(["Ada's agent, Low tide is at 13:20."]);
  await writes("Low tide is at 13:20. So we");
  await writes("Low tide is at 13:20. So we go at noon.");
  expect((await heard(page)).slice(1)).toEqual(["So we go at noon."]);
  // What stands there until the answer comes says something, too, and then the answer does.
  await set(page, { lines: [...lines, line(4, "Thinking…", "Ada's agent")] });
  expect((await heard(page)).slice(2)).toEqual(["Ada's agent, Thinking…"]);
  await set(page, { lines: [...lines, line(4, "Bring a lamp.", "Ada's agent")] });
  expect((await heard(page)).slice(3)).toEqual(["Bring a lamp."]);
});

test("one hears an answer with marks to its end, also when somebody has stopped in the middle of one", async ({
  page,
}) => {
  await open(page);
  const { lines } = await page.evaluate(() => (window as unknown as Shown).app.state());
  const writes = (says: string): Promise<void> =>
    set(page, { lines: [...lines, { ...line(3, says, "Ada's agent"), hasMarks: true }] });
  // Until it ends, a mark is a sign like any other. After that, it's gone, and the words from before stand there otherwise.
  await writes("Run `bun");
  expect(await heard(page)).toEqual(["Ada's agent, Run `bun"]);
  await writes("Run `bun dev`. See [the pl");
  expect((await heard(page)).slice(1)).toEqual(["bun dev. See [the pl"]);
  await writes("Run `bun dev`. See [the plan](/plans/7) for **all of it**.");
  expect((await heard(page)).slice(2)).toEqual(["the plan for all of it."]);
  await writes("Run `bun dev`. See [the plan](/plans/7) for **all of it**. Bye.");
  expect((await heard(page)).slice(3)).toEqual(["Bye."]);
  // Other words, and not more of them, are nothing new.
  await writes("Run `bun dev`. See [the plan](/plans/8) for **most of it**. Bye.");
  expect(await heard(page)).toHaveLength(4);
});

/** As the translator of a browser does it: it puts elements of its own around all words, also around those that come later. */
function translate(): void {
  const app = document.getElementById("app") as HTMLElement;
  const change = (): void => {
    const [all, walker] = [[] as Text[], document.createTreeWalker(app, NodeFilter.SHOW_TEXT)];
    while (walker.nextNode()) {
      const text = walker.currentNode as Text;
      if (text.data.trim() && text.parentElement?.localName !== "font") {
        all.push(text);
      }
    }
    for (const text of all) {
      const font = document.createElement("font");
      font.textContent = text.data.toUpperCase();
      text.replaceWith(font);
    }
  };
  change();
  new MutationObserver(change).observe(app, { subtree: true, childList: true });
}
test("on a page that somebody translates, one hears that as well", async ({ page }) => {
  await open(page);
  await page.evaluate(translate);
  await set(page, { note: "Message sent" });
  await add(page, line(3, "Me too!", "Ben"));
  expect(await heard(page)).toEqual(["MESSAGE SENT, UNDO", "BEN, ME TOO!"]);
  // Nothing about them is new, although they say something else now than the app does.
  await set(page, { isOffline: true });
  expect((await heard(page)).slice(2)).toEqual(["RECONNECTING…"]);
});

test("one hears what comes in at the end of a long list, also far away from there", async ({
  page,
}) => {
  const lines = Array.from({ length: 1000 }, (_, id) => line(id, `Ship ${id}`));
  await open(page, { on: "Log", lines });
  const ships = page.getByRole("group", { name: "Ships" });
  await expect(ships.getByText("Ship 999", { exact: true })).toBeVisible();
  await ships.evaluate((view) => {
    view.scrollTop = -20_000;
  });
  // The last ones go once a browser has said that somebody has scrolled.
  await page.clock.runFor(1000);
  await expect(ships.getByText("Ship 999", { exact: true })).toHaveCount(0);
  // Rows that only come into sight are nothing new.
  expect(await heard(page)).toEqual([]);
  await add(page, line(1000, "A lantern ship"));
  expect(await heard(page)).toEqual(["A lantern ship"]);
  await expect(ships.getByText("A lantern ship")).toHaveCount(0);
});

test("in the chat of the demo, one hears the others and not oneself", async ({ page }) => {
  await openTrees(page);
  await openTalk(page);
  await listen(page);
  await write(page, "The boat is here.", "Ben");
  await expect.poll(() => said(page)).toEqual(["Ben, The boat is here."]);
  // Nobody sees the marks that somebody has typed. It's still their own.
  await draft(page).fill("On my way to **the gate**, see https://a.example/map");
  await draft(page).press("Enter");
  // It goes from one list to another once the server has it.
  await expect(messages(page).getByRole("listitem").last()).toHaveText(
    /On my way to the gate, see https:\/\/a\.example\/map\s*Sent$/,
  );
  await button(page, "Older messages").click();
  await expect(messages(page).getByRole("listitem")).toHaveCount(112);
  await write(page, "Bring the lamps.", "Cleo");
  await expect.poll(() => said(page)).toEqual(["Ben, The boat is here.", "Cleo, Bring the lamps."]);
});

test("what gets read out costs nothing, neither when it comes nor when it goes", async ({
  page,
}) => {
  await openTrees(page);
  await countIn(page);
  // With more motion, the others make room for a new message a bit longer.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/talk/index.html?every=0");
  await expect(page.locator("#app canvas")).toBeVisible();
  const come = (): Promise<void> =>
    page.evaluate(() =>
      (window as unknown as Talk).set(({ messages: all }) => ({
        messages: [...all, { id: 1000, who: "Ben", says: "The boat is here." }],
      })),
    );
  await costs(page, come, PICTURE);
  const isRead = async (): Promise<void> => {
    await expect(place(page)).toHaveText("Ben, The boat is here.");
    await expect(place(page)).toBeEmpty(PATIENT);
  };
  await costs(page, isRead, NOTHING);
});

test("whoever looks for the words of a note finds only that one", async ({ page }) => {
  await runApp(page, "aloud-app.ts", [390, 600], true);
  await page.evaluate(() => (window as unknown as Shown).app.play(true));
  await set(page, { note: "Message sent" });
  await nothingFor(page, QUIET);
  await expect(page.getByText("Message sent")).toHaveCount(1);
  expect(
    await page.locator("#app").evaluate((app) => app.textContent?.split("Message sent")),
  ).toHaveLength(2);
});

test("a browser tells a screen reader of that place", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chrome says what it tells one");
  // The tree is closed here, as in every app.
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.clock.install();
  await runApp(page, "aloud-app.ts", [390, 600], true);
  await page.evaluate(() => (window as unknown as Shown).app.play(true));
  await page.clock.pauseAt(Date.now() + 60_000);
  await set(page, { note: "Message sent" });
  await page.clock.runFor(QUIET);
  const client = await page.context().newCDPSession(page);
  const { nodes } = await client.send("Accessibility.getFullAXTree");
  const log = nodes.find(({ role }) => role?.value === "log");
  const about = Object.fromEntries(
    (log?.properties ?? []).map(({ name, value }) => [name, value.value]),
  );
  expect(about).toMatchObject({ live: "polite", relevant: "additions" });
  const wordsOf = (id: string): readonly unknown[] => {
    const node = nodes.find(({ nodeId }) => nodeId === id);
    const own = node?.role?.value === "StaticText" ? [node.name?.value] : [];
    return [...own, ...(node?.childIds ?? []).flatMap(wordsOf)];
  };
  expect(wordsOf(log?.nodeId ?? "")).toEqual(["Message sent, Undo"]);
});

const setHidden = (page: Page, value: boolean): Promise<void> =>
  page.evaluate((hidden) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event("visibilitychange"));
  }, value);

test("onRead fires once at exact reading times, waits 20 s for Undo, and leaves plain notes without onRead", async ({
  page,
}) => {
  await open(page, { on: "Notes", isOffline: true });
  const main = page.locator("main");
  await set(page, {
    notes: [
      { id: 1, says: "Saved" },
      { id: 2, says: "Removed", hasUndo: true },
      { id: 3, says: "Hi", keep: true },
    ],
  });
  await page.clock.runFor(3119);
  expect(await reads(page)).toEqual([]);
  await page.clock.runFor(1);
  expect(await reads(page)).toEqual(["note:3"]);
  await expect(main.getByText("Hi", { exact: true })).toBeVisible();
  await page.clock.runFor(179);
  await expect(main.getByText("Saved", { exact: true })).toBeVisible();
  await page.clock.runFor(1);
  await expect(main.getByText("Saved", { exact: true })).toHaveCount(0);
  expect(await reads(page)).toEqual(["note:3", "note:1"]);
  await page.clock.runFor(16_699);
  await expect(main.getByText("Removed", { exact: true })).toBeVisible();
  await page.clock.runFor(1);
  await expect(main.getByText("Removed", { exact: true })).toHaveCount(0);
  expect(await reads(page)).toEqual(["note:3", "note:1", "note:2"]);
  await page.clock.runFor(30_000);
  await expect(main.getByText("Reconnecting…", { exact: true })).toBeVisible();
  expect(await reads(page)).toEqual(["note:3", "note:1", "note:2"]);
});

test("hover, touch, focus, a dialog in front, and a hidden tab hold notes and restart full time", async ({
  page,
}) => {
  await open(page, { on: "Notes" });
  const main = page.locator("main");
  await set(page, { notes: [{ id: 1, says: "Saved" }] });
  const saved = main.getByText("Saved", { exact: true });
  // Mouse hover holds and restarts full 3300 ms.
  await page.clock.runFor(2500);
  await saved.hover();
  await page.clock.runFor(5000);
  await expect(saved).toBeVisible();
  await page.mouse.move(1, 1);
  await page.clock.runFor(3299);
  await expect(saved).toBeVisible();
  // Touch finger holds and restarts without getting stuck on mobile :hover.
  await saved.dispatchEvent("pointerdown", { pointerType: "touch", pointerId: 1, bubbles: true });
  await page.clock.runFor(5000);
  await expect(saved).toBeVisible();
  await page.evaluate(() =>
    window.dispatchEvent(new PointerEvent("pointerup", { pointerType: "touch", pointerId: 1 })),
  );
  await page.clock.runFor(3299);
  await expect(saved).toBeVisible();
  // Focus inside any note holds all notes until focus leaves.
  await set(page, {
    notes: [
      { id: 1, says: "Saved" },
      { id: 2, says: "Removed", hasUndo: true },
    ],
  });
  await focus(main.getByRole("button", { name: "Undo" }));
  await page.clock.runFor(5000);
  await expect(saved).toBeVisible();
  await focus(main.getByRole("button", { name: "Copy the link" }));
  await page.clock.runFor(2000);
  // Open dialog holds notes behind it, while a note drawn after the dialog still fires.
  await set(page, { hasDialog: true, hasOverDialog: true });
  await page.clock.runFor(3659);
  await expect(main.getByText("Over dialog", { exact: true })).toBeVisible();
  await page.clock.runFor(1);
  await expect(main.getByText("Over dialog", { exact: true })).toBeHidden();
  expect(await reads(page)).toContain("over");
  await page.clock.runFor(5000);
  await expect(saved).toBeVisible();
  await set(page, { hasDialog: false });
  await page.clock.runFor(2000);
  // Hidden tab holds and restarts full time when visible again.
  await setHidden(page, true);
  await page.clock.runFor(10_000);
  await expect(saved).toBeVisible();
  await setHidden(page, false);
  await page.clock.runFor(3299);
  await expect(saved).toBeVisible();
  await page.clock.runFor(1);
  await expect(saved).toHaveCount(0);
});

test("stacked notes keep focus and remaining clocks when the middle goes, glide, and rest quietly", async ({
  page,
}) => {
  await open(page, { on: "Notes" });
  const main = page.locator("main");
  const copy = main.getByRole("button", { name: "Copy the link" });
  await focus(copy);
  await set(page, { notes: [{ id: 1, says: "First", hasUndo: true }] });
  await page.clock.runFor(1000);
  await set(page, {
    notes: [
      { id: 1, says: "First", hasUndo: true },
      { id: 2, says: "Saved" },
    ],
  });
  await page.clock.runFor(1000);
  await set(page, {
    notes: [
      { id: 1, says: "First", hasUndo: true },
      { id: 2, says: "Saved" },
      { id: 3, says: "Copied link" },
    ],
  });
  await page.clock.runFor(2300);
  await expect(main.getByText("Saved", { exact: true })).toHaveCount(0);
  await expect(copy).toBeFocused();
  // Surviving notes keep their own remaining times instead of resetting.
  await page.clock.runFor(1359);
  await expect(main.getByText("Copied link", { exact: true })).toBeVisible();
  await page.clock.runFor(1);
  await expect(main.getByText("Copied link", { exact: true })).toHaveCount(0);
  await page.clock.runFor(14_339);
  await expect(main.getByText("First", { exact: true })).toBeVisible();
  await page.clock.runFor(1);
  await expect(main.getByText("First", { exact: true })).toHaveCount(0);
  await page.evaluate(() => (window as unknown as Shown).app.close());
});

test("stacked notes glide in engine mode and settle to zero cost at rest", async ({ page }) => {
  await countIn(page);
  await runApp(page, "aloud-app.ts", [390, 600], true);
  await set(page, {
    on: "Notes",
    notes: [
      { id: 1, says: "First", hasUndo: true },
      { id: 2, says: "Ok" },
      { id: 3, says: "Third", hasUndo: true },
    ],
  });
  await page.evaluate(() => (window as unknown as Shown).app.play(false));
  await expect(page.locator("#app canvas:not([hidden])")).toBeVisible();
  await expect(page.locator("main").getByText("Ok", { exact: true })).toHaveCount(0, PATIENT);
  await expect(page.locator("main").getByText("First", { exact: true })).toBeVisible();
  await expect(page.locator("main").getByText("Third", { exact: true })).toBeVisible();
  await rests(page);
  await costs(page, () => nothingFor(page, 1000), NOTHING);
});

test("a button with onRead announces Copied once, ignores hover and focus on itself, and reverts quietly", async ({
  page,
}) => {
  await open(page, { on: "Notes" });
  const copy = page.getByRole("button", { name: "Copy the link" });
  await copy.click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await heard(page)).toEqual(["Copied"]);
  await page.clock.runFor(3359 - QUIET);
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  await page.clock.runFor(1);
  await expect(copy).toBeVisible();
  expect(await heard(page)).toEqual(["Copied"]);
  // Pressing again announces Copied again, and pressing a second button while the first is Copied announces too.
  await copy.click();
  expect(await heard(page)).toEqual(["Copied", "Copied"]);
  await page.getByRole("button", { name: "Copy address" }).click();
  expect(await heard(page)).toEqual(["Copied", "Copied", "Copied"]);
});
