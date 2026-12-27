// Fields for many lines, used like a person uses them: always as high as somebody has drawn, or one line at first, and more
// while somebody writes. All of it once with the engine and once without, because nobody should notice who draws.
import { expect, type Locator, type Page, test } from "playwright/test";
import { numbers } from "../demo/same/random";
import type { App, State } from "./lines-app";
import { expectSame } from "./pictures";
import { runApp } from "./run-app";

const DESK = [900, 700] as const;
const PHONE = [390, 844] as const;
type Size = typeof DESK | typeof PHONE;
/** So high is a line, and so high a field with one. */
const [LINE, ONE] = [22, 44];

const open = (page: Page, size: Size = DESK, isPlain = false): Promise<void> =>
  runApp(page, "lines-app.ts", size, isPlain);
const now = (page: Page): Promise<State> =>
  page.evaluate(() => (window as unknown as { app: App }).app.now());
const field = (page: Page, name: string): Locator =>
  page.getByRole("textbox", { name: new RegExp(`^${name}`) });
const message = (page: Page): Locator => field(page, "Write a message");
const about = (page: Page): Locator => field(page, "A few words");
const highOf = async (element: Locator): Promise<number> =>
  (await element.boundingBox())?.height ?? 0;
const scrolledTo = (element: Locator): Promise<number> =>
  element.evaluate(({ scrollTop }) => scrollTop);
/** Two more pictures of the screen. By then, everything has been drawn. */
const drawn = (page: Page): Promise<unknown> =>
  page.evaluate(
    () =>
      new Promise((then) => {
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(then)));
      }),
  );

/** A page shows what came in with its next picture. */
async function set(page: Page, change: Partial<State>): Promise<void> {
  await page.evaluate((to) => (window as unknown as { app: App }).app.set(to), change);
  await drawn(page);
}

test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});
// The engine has laid out the same page as the browser, all the time.
test.afterEach(async ({ page }) => {
  const wrong = await page.evaluate(() => (window as unknown as { app?: App }).app?.wrong);
  expect(wrong ?? []).toEqual([]);
});

/** A test that runs on a desk and on a phone, once drawn by the engine and once by the browser. */
function always(name: string, use: (page: Page, size: Size) => Promise<void>): void {
  for (const [where, size] of [["desk", DESK] as const, ["phone", PHONE] as const]) {
    for (const isPlain of [false, true]) {
      const who = isPlain ? "browser" : "engine";
      test(`${name} (on a ${where}, drawn by the ${who})`, async ({ page }) => {
        await page.setViewportSize({ width: size[0], height: size[1] });
        await open(page, size, isPlain);
        await use(page, size);
      });
    }
  }
}

always("a field with six lines is always so high, and its words roll in it", async (page) => {
  const high = ONE + LINE * 5;
  expect(await highOf(about(page))).toBe(high);
  await about(page).click();
  for (const word of ["one", "two", "three", "four", "five", "six"]) {
    await page.keyboard.type(word);
    await page.keyboard.press("Enter");
  }
  expect(await highOf(about(page))).toBe(high);
  await page.keyboard.type("seven");
  expect(await scrolledTo(about(page))).toBeGreaterThan(0);
  expect(await highOf(about(page))).toBe(high);
  expect((await now(page)).About).toBe("one\ntwo\nthree\nfour\nfive\nsix\nseven");
});

always("one that grows does it line by line, and all else makes room", async (page) => {
  const said = page.getByRole("group", { name: "Said" });
  const send = page.getByRole("button", { name: "Send" });
  const [room, name] = [await highOf(said), await field(page, "Your name").boundingBox()];
  await message(page).click();
  for (let line = 1; line <= 7; line++) {
    await page.keyboard.type(`Line ${line}`);
    const more = (Math.min(5, line) - 1) * LINE;
    expect(await highOf(message(page)), `with ${line} lines`).toBe(ONE + more);
    // What stands above it gives up just as much, and what stands below stays where it is.
    expect(await highOf(said)).toBeCloseTo(room - more, 1);
    expect(await field(page, "Your name").boundingBox()).toEqual(name);
    // The drawing says that this one stays at the lower edge.
    const [one, other] = [await message(page).boundingBox(), await send.boundingBox()];
    expect((other?.y ?? 0) + (other?.height ?? 0)).toBeCloseTo((one?.y ?? 0) + (one?.height ?? 0));
    await page.keyboard.press("Shift+Enter");
  }
  expect(await scrolledTo(message(page))).toBeGreaterThan(0);
  // Without line breaks of its own, a long sentence does the same.
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type(
    "Somebody left a perfectly fine umbrella in the reading room again. ".repeat(2),
  );
  const high = await highOf(message(page));
  expect(high).toBeGreaterThan(ONE);
  expect((high - ONE) % LINE).toBeCloseTo(0);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Delete");
  expect(await highOf(message(page))).toBe(ONE);
  expect(await highOf(said)).toBeCloseTo(room, 1);
});

test("one that is drawn higher than a line, or takes the rest of a column, is for many lines too", async ({
  page,
}) => {
  await open(page);
  const tags = (): Promise<readonly string[]> =>
    page.locator("input,textarea").evaluateAll((all) => all.map(({ tagName }) => tagName));
  // The last one is a field as all others are.
  expect(await tags()).toEqual([...Array.from({ length: 5 }, () => "TEXTAREA"), "INPUT"]);
  for (const name of ["Write a plan", "Notes"]) {
    const high = await highOf(field(page, name));
    await field(page, name).click();
    await page.keyboard.type("one");
    await page.keyboard.press("Enter");
    await page.keyboard.type("two");
    expect(await highOf(field(page, name))).toBe(high);
  }
  expect(await now(page)).toMatchObject({ Plan: "one\ntwo", Notes: "one\ntwo" });
});

always("Enter does what code says, and Shift+Enter makes a new line", async (page) => {
  await message(page).click();
  await page.keyboard.type("Hello");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("Ada");
  expect((await now(page)).Message).toBe("Hello\nAda");
  await page.keyboard.press("Enter");
  expect(await now(page)).toMatchObject({ Message: "", said: ["Hello\nAda"] });
  await expect(message(page)).toHaveValue("");
  await expect(message(page)).toBeFocused();
  expect(await highOf(message(page))).toBe(ONE);
  // Code does nothing with it now.
  await set(page, { sends: false });
  await page.keyboard.type("Hello");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Ben");
  expect(await now(page)).toMatchObject({ Message: "Hello\nBen", said: ["Hello\nAda"] });
});

test("Enter only ends a word that somebody still puts together", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test put a word together.");
  await open(page);
  await message(page).click();
  const chrome = await page.context().newCDPSession(page);
  const text = "にほん";
  await chrome.send("Input.imeSetComposition", { text, selectionStart: 3, selectionEnd: 3 });
  // This is how a keyboard says it: the key belongs to the word.
  const enter = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 229 };
  await chrome.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...enter });
  await chrome.send("Input.insertText", { text: "日本" });
  expect(await now(page)).toMatchObject({ Message: "日本", said: [] });
  await page.keyboard.press("Enter");
  expect(await now(page)).toMatchObject({ Message: "", said: ["日本"] });
});

test("a word stays that somebody still puts together when code turns the field off", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test put a word together.");
  await open(page);
  const chrome = await page.context().newCDPSession(page);
  for (const [name, one] of [
    ["Message", message(page)],
    ["Name", field(page, "Your name")],
  ] as const) {
    await one.click();
    const text = "にほ";
    await chrome.send("Input.imeSetComposition", { text, selectionStart: 2, selectionEnd: 2 });
    await set(page, { isOff: true });
    await chrome.send("Input.insertText", { text: "日本" });
    expect((await now(page))[name]).toBe("にほ");
    await set(page, { isOff: false });
    await page.keyboard.type("!");
    expect((await now(page))[name]).toBe("にほ!");
    // The word is over, so code can write something else in there again.
    await set(page, { [name]: "日本" });
    await expect(one).toHaveValue("日本");
  }
});

/** Twenty lines, some of them empty, and one that is longer than the field. */
const LONG = Array.from({ length: 20 }, (_, k) =>
  k % 7 === 3 ? "" : k === 9 ? "A long one. ".repeat(12).trim() : `Line ${k}`,
).join("\n");
/** As a hand does it: the browser takes the words out of its clipboard. */
const paste = (element: Locator, words: string): Promise<void> =>
  element.evaluate((_, text) => {
    document.execCommand("insertText", false, text);
  }, words);

always("line breaks come out as they went in", async (page) => {
  await message(page).click();
  await paste(message(page), LONG);
  expect((await now(page)).Message).toBe(LONG);
  expect(await highOf(message(page))).toBe(ONE + LINE * 4);
  await page.keyboard.press("Enter");
  expect(await now(page)).toMatchObject({ Message: "", said: [LONG] });
  expect(await highOf(message(page))).toBe(ONE);
  // Windows ends a line with two signs, and a browser makes one of them.
  await set(page, {
    Message: "One\r\nTwo\rThree",
    About: "\n\nBelow two empty ones",
    Name: "On\ne",
  });
  await expect(message(page)).toHaveValue("One\nTwo\nThree");
  expect(await highOf(message(page))).toBe(ONE + LINE * 2);
  await expect(about(page)).toHaveValue("\n\nBelow two empty ones");
  await expect(field(page, "Your name")).toHaveValue("One");
});

always("code can set something else while somebody types, and the cursor stays", async (page) => {
  await message(page).click();
  await page.keyboard.type("Hello Ada");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("Bye");
  for (const _ of "Bye") {
    await page.keyboard.press("ArrowLeft");
  }
  // It has the same words behind the cursor, and three lines more before it.
  await set(page, { Message: "One\nTwo\nThree\nHello Ada\nBye" });
  expect(await highOf(message(page))).toBe(ONE + LINE * 4);
  await page.keyboard.type("Good");
  expect((await now(page)).Message).toBe("One\nTwo\nThree\nHello Ada\nGoodBye");
  await set(page, { Message: "" });
  expect(await highOf(message(page))).toBe(ONE);
  await page.keyboard.type("Hi");
  expect((await now(page)).Message).toBe("Hi");
});

always("code can turn a field off, and whoever was writing goes on afterwards", async (page) => {
  const heard = (): Promise<number> =>
    page.evaluate(() => (window as unknown as { app: App }).app.heard);
  for (const [name, one, words, after] of [
    ["Message", message(page), ["Hello", "Ada"], "Hello\nA!da"],
    ["Name", field(page, "Your name"), ["Ben"], "B!en"],
  ] as const) {
    await one.click();
    for (const [k, word] of words.entries()) {
      await page.keyboard.press(k > 0 ? "Shift+Enter" : "End");
      await page.keyboard.type(word);
    }
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    const before = [await now(page), await heard(), await highOf(one)];
    await set(page, { isOff: true });
    await expect(one).toBeFocused();
    await expect(one).toHaveAttribute("aria-disabled", "true");
    await expect(one).not.toBeEditable();
    // Not even Enter does anything, and neither do words from the clipboard.
    await page.keyboard.type("xyz");
    for (const key of ["Backspace", "Delete", "Enter", "Shift+Enter"]) {
      await page.keyboard.press(key);
    }
    await paste(one, LONG);
    await expect(one).toHaveValue(words.join("\n"));
    await set(page, { isOff: false });
    expect([await now(page), await heard(), await highOf(one)]).toEqual(before);
    // The cursor is where it was, without a press.
    await expect(one).toBeFocused();
    await page.keyboard.type("!");
    expect((await now(page))[name]).toBe(after);
  }
});

always("whoever types goes on when somebody else draws their field higher", async (page) => {
  const name = field(page, "Your name");
  await name.click();
  await page.keyboard.type("Ada");
  await page.keyboard.press("ArrowLeft");
  await set(page, { isHigher: true });
  // A field for many lines is another element. The cursor is in that one now, at the same letter.
  await expect(name).toBeFocused();
  expect(await highOf(name)).toBe(ONE + LINE * 2);
  await page.keyboard.type("l");
  await page.keyboard.press("Enter");
  expect((await now(page)).Name).toBe("Adl\na");
  await set(page, { Name: "Ada" });
  await page.keyboard.press("End");
  await set(page, { isHigher: false });
  await expect(name).toBeFocused();
  expect(await highOf(name)).toBe(ONE);
  await page.keyboard.type("!");
  expect((await now(page)).Name).toBe("Ada!");
  // One that nobody has changed stays the same one, with all that stands in it.
  await message(page).click();
  await page.keyboard.type("Hello");
  await page.keyboard.press("Shift+Enter");
  await message(page).evaluate((one) => one.setAttribute("data-same", ""));
  await set(page, { isHigher: true });
  await expect(message(page)).toHaveValue("Hello\n");
  await page.keyboard.type("Ada");
  expect((await now(page)).Message).toBe("Hello\nAda");
  expect(await highOf(message(page))).toBe(ONE + LINE);
});

always("the browser helps: one can mark, undo, and a word can be wrong", async (page) => {
  const all = await page.locator("textarea").evaluateAll((fields) =>
    fields.map((one) => [
      (one as HTMLTextAreaElement).spellcheck,
      // With this one, a phone suggests no words.
      one.getAttribute("autocomplete"),
      one.getAttribute("autocorrect"),
    ]),
  );
  expect(new Set(all.map((one) => JSON.stringify(one)))).toEqual(new Set(["[true,null,null]"]));
  await message(page).click();
  await page.keyboard.type("Hello");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("Ada");
  const [wide, { x = 0, y = 0 } = {}] = [9, (await message(page).boundingBox()) ?? {}];
  // From the first line into the second one.
  await page.mouse.move(x + 12 + wide, y + 22);
  await page.mouse.down();
  await page.mouse.move(x + 200, y + 44, { steps: 5 });
  await page.mouse.up();
  const marked = await message(page).evaluate((one) => {
    const { value, selectionStart, selectionEnd } = one as HTMLTextAreaElement;
    return value.slice(selectionStart, selectionEnd);
  });
  expect(marked).toMatch(/^e?llo\nAda$/);
  await page.keyboard.type("i");
  await expect(message(page)).toHaveValue(/^He?i$/);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(message(page)).toHaveValue("Hello\nAda");
  expect((await now(page)).Message).toBe("Hello\nAda");
  expect(await highOf(message(page))).toBe(ONE + LINE);
});

test("a screen reader hears a field for many lines, with its name and its hint", async ({
  page,
}) => {
  await open(page);
  const name = "A few words about you, and then about your dragon";
  await expect(page.getByRole("textbox", { name, exact: true })).toHaveAttribute(
    "placeholder",
    name,
  );
  await expect(field(page, "Nobody writes here")).toBeDisabled();
  // Code can say that, too. Then somebody can still go there and read it.
  await set(page, { isOff: true });
  const off = page.locator("[readonly][aria-disabled=true]:enabled");
  await expect(off).toHaveCount(5);
  await expect(page.locator("textarea,input")).toHaveCount(6);
  await set(page, { isOff: false });
  await expect(off).toHaveCount(0);
  // No line in there stands in an element that somebody could get lost in.
  await expect(page.getByRole("textbox")).toHaveCount(6);
  await expect(page.locator("textarea[enterkeyhint=go]")).toHaveCount(1);
});

test("without the focus, a field shows the lines that somebody has rolled to", async ({ page }) => {
  await open(page);
  await set(page, { About: LONG, Message: LONG });
  await page.addStyleTag({ content: "textarea{caret-color:transparent}" });
  for (const [one, other] of [
    [message(page), about(page)],
    [about(page), message(page)],
  ] as const) {
    const box = (await one.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
    await page.mouse.move(box.x + 30, box.y + 30);
    for (const by of [30, 170, -60, 900]) {
      await page.mouse.wheel(0, by);
      await expect.poll(() => scrolledTo(one)).toBeGreaterThan(0);
      await drawn(page);
      const engine = await one.screenshot();
      const to = await scrolledTo(one);
      await one.evaluate((element) => element.focus({ preventScroll: true }));
      await one.evaluate((element, top) => element.scrollTo(0, top), to);
      await drawn(page);
      await page.addStyleTag({ content: ":focus{outline:none!important}" });
      const html = await one.screenshot();
      await expectSame(page, test.info(), { html, engine });
      await other.focus();
      await expect.poll(() => scrolledTo(one)).toBe(to);
    }
  }
});

const WORDS = [
  ...["a", "I", "it's", "dragon", "harbour,", "umbrella", "yes.", "12:30", "(or not)", "—", "“so”"],
  ...["unbelievablyuninterruptedlylongwordsgoondownthere", "https://picnic.example/plans?a=1&b=2"],
  ...["雨がやんだら、", "屋根の上の「猫」が", "戻る。", "カタカナ", "漢字", "。"],
  ...["صباح", "الخير،", "سأحضر", "القهوة", "123", "ab‎"],
  ...["🧦", "👩‍🚀", "é", "ß", "naïve", "\t", "  "],
];
/** Words of all kinds, with some empty lines, and room at the end of a line now and then. */
function randomText(seed: number): string {
  const next = numbers(seed);
  const one = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  // Mostly somebody writes in one language, and now and then in all of them.
  const from = one([WORDS.slice(0, 13), WORDS.slice(13, 19), WORDS.slice(19, 25), WORDS, WORDS]);
  const count = 1 + Math.floor(next() * 40);
  const parts = Array.from({ length: count }, () => {
    const end = next();
    return `${one(from)}${end < 0.08 ? "\n" : end < 0.12 ? "\n\n" : end < 0.16 ? "   " : " "}`;
  });
  return parts.join("");
}
/** Safari puts a kana up to half a pixel further than its own canvas does. A line that ends elsewhere is far more. */
const LINES = { close: 130 };
/** The browser draws everything, as it does for one field while somebody types there. */
const setPlain = async (page: Page, isPlain: boolean): Promise<void> => {
  await page.evaluate((is) => (window as unknown as { app: App }).app.setPlain(is), isPlain);
  await expect(page.locator("canvas")).toBeVisible({ visible: !isPlain });
};

test("100 random texts have the same lines, whoever draws them", async ({ page }) => {
  await open(page);
  for (let seed = 0; seed < 100; seed += 4) {
    const texts = [0, 1, 2, 3].map((more) => randomText(seed + more));
    await set(page, { texts });
    const engine = await page.screenshot();
    await setPlain(page, true);
    const html = await page.screenshot();
    await setPlain(page, false);
    await test.step(JSON.stringify(texts), () =>
      expectSame(page, test.info(), { html, engine }, LINES),
    );
  }
});

for (const look of ["office", "quickdraw"] as const) {
  test(`the look "${look}" shows them the same way, whoever draws them`, async ({ page }) => {
    await open(page);
    await page.evaluate((to) => (window as unknown as { app: App }).app.wear(to), look);
    await set(page, { About: LONG, Plan: "One\nTwo", Message: LONG, Name: "Ada" });
    const engine = await page.screenshot();
    await setPlain(page, true);
    await expectSame(page, test.info(), { html: await page.screenshot(), engine });
  });
}

/** The colors of a field, of its words and of its hint. */
const colorsOf = (one: Locator): Promise<readonly string[]> =>
  one.evaluate((element) => {
    // Where it has many lines, its box stands around it.
    const box = element.matches(".in") ? (element.parentElement as Element) : element;
    const { backgroundColor, boxShadow } = getComputedStyle(box);
    const hint = getComputedStyle(element, "::placeholder").color;
    return [backgroundColor, boxShadow, getComputedStyle(element).color, hint];
  });
for (const look of ["bones", "office", "quickdraw"] as const) {
  test(`"${look}" shows a field that code has turned off as one that is drawn disabled`, async ({
    page,
  }) => {
    await open(page);
    await page.evaluate((to) => (window as unknown as { app: App }).app.wear(to), look);
    await message(page).focus();
    const [, , live] = await colorsOf(message(page));
    await message(page).blur();
    const fields = ["A few words", "Write a plan", "Notes", "Write a message", "Your name"];
    await set(page, { About: LONG, Message: "One\nTwo", isOff: true });
    const some = await page.screenshot();
    await set(page, { Name: "Ada", Message: "" });
    const others = await page.screenshot();
    // Then the browser draws the words of this one, in the same color.
    await message(page).focus();
    const drawnOff = field(page, "Nobody writes here");
    await setPlain(page, true);
    const off = await colorsOf(drawnOff);
    for (const name of fields) {
      await expect.poll(() => colorsOf(field(page, name)), { message: name }).toEqual(off);
    }
    await setPlain(page, false);
    const [, , ink, hint] = await colorsOf(message(page));
    expect([ink, hint]).toEqual(off.slice(2));
    // Nobody takes that for something that somebody has written.
    expect(hint).not.toBe(live);
    await message(page).blur();
    await setPlain(page, true);
    await expectSame(page, test.info(), { html: await page.screenshot(), engine: others });
    await set(page, { About: LONG, Message: "One\nTwo", Name: "" });
    await expectSame(page, test.info(), { html: await page.screenshot(), engine: some });
  });
}

test("nobody sees a difference when the focus comes or goes", async ({ page }) => {
  await open(page);
  await page.addStyleTag({
    content: "textarea{caret-color:transparent}:focus{outline:none!important}",
  });
  await set(page, { texts: [LONG, ...[25, 31, 58].map(randomText)] });
  for (const name of ["One", "Two", "Three", "Four"]) {
    const one = page.getByRole("textbox", { name });
    await drawn(page);
    const engine = await page.screenshot();
    await one.evaluate((element) => {
      // Firefox goes to wherever the cursor is.
      (element as HTMLTextAreaElement).setSelectionRange(0, 0);
      element.focus();
    });
    await drawn(page);
    await expectSame(page, test.info(), { html: await page.screenshot(), engine }, LINES);
    await one.blur();
  }
});

test("where a browser can't let a field grow, we do it", async ({ page }) => {
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS) as (...what: readonly string[]) => boolean;
    CSS.supports = (...what: readonly string[]) => what[0] !== "field-sizing" && supports(...what);
  });
  await open(page);
  await page.addStyleTag({ content: ".qd textarea{field-sizing:fixed!important}" });
  const one = message(page);
  await one.click();
  for (let line = 1; line <= 7; line++) {
    await page.keyboard.type(`Line ${line}`);
    expect(await highOf(one), `with ${line} lines`).toBe(ONE + (Math.min(5, line) - 1) * LINE);
    await page.keyboard.press("Shift+Enter");
  }
  expect(await scrolledTo(one)).toBeGreaterThan(0);
  await page.keyboard.press("Enter");
  expect(await highOf(one)).toBe(ONE);
  const Message = "Somebody left a perfectly fine umbrella in the reading room again.";
  await set(page, { Message });
  expect(await highOf(one)).toBe(ONE + LINE);
  await set(page, { isHigher: true });
  expect(await highOf(one)).toBe(ONE + LINE);
  await set(page, { isHigher: false });
  // With less room, the same words take more lines.
  await page.evaluate(() => {
    (document.getElementById("app") as HTMLElement).style.width = "700px";
  });
  await expect.poll(() => highOf(one)).toBe(ONE + LINE * 2);
  await field(page, "Your name").focus();
  await drawn(page);
  const engine = await page.screenshot();
  await setPlain(page, true);
  await expectSame(page, test.info(), { html: await page.screenshot(), engine }, LINES);
});
