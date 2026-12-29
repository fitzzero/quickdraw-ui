// Lists that somebody has scrolled, long ones above all. Nobody loses their place in one, and every row can
// be reached, although only some of them exist.
import { expect, type Locator, type Page, test } from "playwright/test";
import { column, drawing, row as line, screen, text } from "#draw/index";
import { write } from "#twin/write";
import type { Playing } from "#web/playing";
import { look } from "../demo/chats/look";
import { chatsWith } from "../demo/chats/screen";
import type { Setter, State } from "../demo/team/main";
import { drawnBy, flip, openPage } from "./pages";
import { expectSame, photoOf } from "./pictures";

type Hatch = Window & { set: Setter<State>; playing: Playing };
type Person = State["groups"][number]["people"][number];

const list = (page: Page): Locator => page.locator(".v");
const rows = (page: Page): Locator => page.locator(".r");
const focused = (page: Page): Locator => page.locator(":focus");
/** Rows come a few at a time, and a busy machine can take a while for all of them. */
const PATIENT = { timeout: 20_000 };
const complete = (page: Page): Promise<void> => expect(rows(page)).toHaveCount(200, PATIENT);
const button = (page: Page, name: string): Locator =>
  page.getByRole("button", { name, exact: true });
const draft = (page: Page): Locator => page.getByRole("textbox", { name: "Write a message" });
/** A chat of the page, by its number. Its name ends with that. */
const chat = (page: Page, id: number): Locator =>
  page.locator("[data-press]", { hasText: new RegExp(` ${id}$`) });

async function openChats(page: Page, isPlain = false, count = 1000): Promise<void> {
  await page.goto(`/chats/index.html?every=0&count=${count}${isPlain ? "&plain" : ""}`);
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
async function scrollTo(page: Page, to: number): Promise<void> {
  await list(page).evaluate((view, top) => {
    view.scrollTop = top;
  }, to);
  await drawn(page);
}
const scrolledTo = (page: Page): Promise<number> =>
  list(page).evaluate(({ scrollTop }) => scrollTop);

/** A row or a box that one sees as a whole: its words, and at which pixels it stands. */
interface Seen {
  readonly says: string;
  readonly clip: { x: number; y: number; width: number; height: number };
}
const seenIn = (page: Page): Promise<readonly Seen[]> =>
  list(page).evaluate((view) => {
    const { top, bottom } = view.getBoundingClientRect();
    const things = view.querySelectorAll<HTMLElement>(".r>*,.in>:not([hidden],:has(.r))");
    return [...things].flatMap((row) => {
      const { x, y, width, height } = row.getBoundingClientRect();
      const isWhole = y >= top && y + height <= bottom && row.querySelector(".r") === null;
      return isWhole ? [{ says: row.innerText, clip: { x, y, width, height } }] : [];
    });
  });
/** Which row it says it is, and of how many, and how far from the top of its list it stands. */
interface Place {
  readonly number: number;
  readonly of: string | null;
  readonly top: number;
}
/** All rows at the same moment. While they come and go, a locator would find some that are gone already. */
const placesIn = (page: Page): Promise<readonly Place[]> =>
  list(page).evaluate((view) =>
    [...view.querySelectorAll(".r")].map((row) => {
      const top = row.parentElement?.getBoundingClientRect().top ?? 0;
      return {
        number: Number(row.getAttribute("aria-posinset")) - 1,
        of: row.getAttribute("aria-setsize"),
        top: row.getBoundingClientRect().top - top,
      };
    }),
  );
/** Does something. After it, a row that one sees has to stand at the same pixel, and look the same. */
async function keeps(page: Page, says: string, change: () => Promise<unknown>): Promise<void> {
  const find = async (): Promise<Seen> => {
    const seen = await seenIn(page);
    const found = seen.find((row) => row.says === says);
    expect(found, `${says} is among ${seen.map((row) => row.says).join(", ")}`).toBeDefined();
    return found as Seen;
  };
  const { clip } = await find();
  const before = await photoOf(page, { clip });
  await change();
  await drawn(page);
  const after = await find();
  expect(after.clip.y).toBeCloseTo(clip.y, 1);
  expect((await photoOf(page, { clip })).equals(before)).toBe(true);
}

// How rows glide to their places is what glide.spec.ts is about.
test.use({
  viewport: { width: 390, height: 844 },
  contextOptions: { reducedMotion: "reduce" },
});
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  page.on("console", (message) => expect.soft(message.text()).not.toMatch(/^(Chats|Team)/));
});
/** A test that runs twice: once the engine draws the page, and once the browser does. */
function always(name: string, use: (page: Page, isPlain: boolean) => Promise<void>): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, ({ page }) =>
      use(page, isPlain));
  }
}

always("nobody gets pushed when a chat comes in above", async (page, isPlain) => {
  await openChats(page, isPlain);
  const send = async (words: string): Promise<void> => {
    await draft(page).fill(words);
    await page.keyboard.press("Enter");
  };
  // Not at the edge of a row, as it is after every real thumb.
  await scrollTo(page, 41_037);
  const [first, second] = await seenIn(page);
  await keeps(page, first?.says ?? "", () => send("Hello"));
  await keeps(page, second?.says ?? "", () => send("Anybody there?"));
  expect(await scrolledTo(page)).toBe(41_037 + 2 * 82);
  // At the very top, one sees who comes in.
  await scrollTo(page, 0);
  await send("Good morning");
  await drawn(page);
  expect((await seenIn(page))[0]?.says).toBe("Good morning");
  expect(await scrolledTo(page)).toBe(0);
});

always("nobody follows a chat that goes to the top", async (page, isPlain) => {
  await openChats(page, isPlain);
  await scrollTo(page, 41_037);
  const [first, second, third] = await seenIn(page);
  // It was the first one that somebody saw as a whole. The next one counts then.
  await keeps(page, second?.says ?? "", async () => {
    await page.getByText(first?.says ?? "", { exact: true }).click();
    await page.mouse.move(1, 1);
    await focused(page).blur();
  });
  await keeps(page, second?.says ?? "", async () => {
    await page.getByText(third?.says ?? "", { exact: true }).click();
    await page.mouse.move(1, 1);
    await focused(page).blur();
  });
  await scrollTo(page, 0);
  const [top, next] = await seenIn(page);
  expect([top?.says, next?.says]).toEqual([third?.says, first?.says]);
});

/** The page looks at what one sees once it has been at rest for so long, in milliseconds. */
const AT_REST = 100;
always("nobody gets pushed after a scroll in the very moment of a look", async (page, isPlain) => {
  // A test says here when that moment is.
  await page.addInitScript((soon) => {
    const later = window.setTimeout;
    let next: (() => void) | undefined;
    const wait = (run: () => void, time?: number): number => {
      if (time !== soon) {
        return later(run, time);
      }
      next = run;
      return 0;
    };
    const looks = (): boolean => {
      const run = next;
      next = undefined;
      run?.();
      return run !== undefined;
    };
    Object.assign(window, { setTimeout: wait, looks });
  }, AT_REST);
  const looks = (to?: number): Promise<boolean> =>
    list(page).evaluate((view, top = view.scrollTop) => {
      view.scrollTop = top;
      return (window as unknown as { looks: () => boolean }).looks();
    }, to);
  await openChats(page, isPlain);
  await scrollTo(page, 3);
  // The rows down there aren't there yet, and the browser hasn't told of this scroll either.
  expect(await looks(41_037), "somebody waits for that").toBe(true);
  await drawn(page);
  await drawn(page);
  expect(await looks(), "and looks once more after it").toBe(true);
  const [first, second] = await seenIn(page);
  await keeps(page, second?.says ?? "", async () => {
    await page.getByText(first?.says ?? "", { exact: true }).click();
    await page.mouse.move(1, 1);
    await focused(page).blur();
  });
});

always("nobody gets pushed in a short list, whatever its rows are like", async (page, isPlain) => {
  await page.goto(`/team/index.html${isPlain ? "?plain" : ""}`);
  if (!isPlain) {
    await expect(page.locator("canvas")).toBeVisible();
  }
  const about = " who has so much to tell that it takes two lines, or even three";
  const group = (id: string, count: number): State["groups"][number] => ({
    id,
    people: Array.from({ length: count }, (_, at) => ({
      ...{ id: `${id} ${at}`, group: id },
      ...(at % 3 === 1 && { about }),
    })),
  });
  const show = (groups: State["groups"]): Promise<void> =>
    page.evaluate((now) => {
      (window as unknown as Hatch).set(() => ({ groups: now }));
    }, groups);
  const [kitchen, garden] = [group("Kitchen", 30), group("Garden", 30)];
  await show([kitchen, garden]);
  await drawn(page);
  const people = (change: (all: readonly Person[]) => readonly Person[]): Promise<void> =>
    show([{ ...kitchen, people: change(kitchen.people) }, garden]);
  const zoe: Person = { id: "Zoe", group: "Kitchen", about };
  await scrollTo(page, 1003);
  const seen = await seenIn(page);
  const [first = "", second = ""] = seen.map(({ says }) => says);
  // Somebody comes, and somebody goes.
  await keeps(page, first, () => people((all) => [zoe, ...all]));
  await keeps(page, first, () => people((all) => all.slice(4)));
  // Somebody above has more to say, and then less.
  await keeps(page, first, () =>
    people((all) => all.map((one, at) => (at < 5 ? { ...one, about } : one))),
  );
  await keeps(page, first, () => people((all) => all));
  // A whole group comes in above, and goes again.
  await keeps(page, first, () => show([group("Attic", 7), kitchen, garden]));
  await keeps(page, first, () => show([kitchen, garden]));
  // The first one itself goes. Then the next one stays.
  const at = kitchen.people.findIndex(({ id }) => first.startsWith(`${id}\n`));
  const isFirst = (_: Person, k: number): boolean => k === at;
  await keeps(page, second, () => people((all) => all.filter((one, k) => !isFirst(one, k))));
  await keeps(page, second, () =>
    people((all) => [...all.filter(isFirst), ...all.slice(0, at), ...all.slice(at + 1)]),
  );
  // And at the very top, one sees who comes in.
  await scrollTo(page, 0);
  await people((all) => [zoe, ...all]);
  await drawn(page);
  expect((await seenIn(page))[0]?.says).toMatch(/^Zoe/);
  expect(await scrolledTo(page)).toBe(0);
});

always("nobody gets pushed among boxes that are no rows", async (page, isPlain) => {
  await page.goto(`/team/index.html${isPlain ? "?plain" : ""}`);
  // Every second one isn't there. It has no place that could say whether somebody sees it.
  const names = Array.from({ length: 120 }, (_, at) => `Line ${at}`);
  const lines = names.map((name, at) => [name, at % 2 === 0 ? text : text.onlyIn("late")]);
  const { boxes, arrows } = drawing({
    Notes: screen({ All: column.rest.scrolls(Object.fromEntries(lines)) }),
  });
  await page.evaluate((notes) => Object.assign(window, { notes }), { boxes, arrows });
  const show = (long: readonly string[]): Promise<void> => {
    const about = " has so much to say that it takes a second line now, or a third";
    const says = names.map((name) => [name, long.includes(name) ? name + about : name]);
    return page.evaluate(
      (values) => {
        const { playing, notes } = window as unknown as Hatch & { notes: never };
        playing.show({ drawing: notes, screen: "Notes", values });
      },
      { All: null, ...Object.fromEntries(says) },
    );
  };
  await show([]);
  if (!isPlain) {
    await expect(page.locator("canvas")).toBeVisible();
  }
  await scrollTo(page, 301);
  // Something above grows, and then something in the middle of what one sees.
  await keeps(page, "Line 20", () => show(["Line 0", "Line 2"]));
  await keeps(page, "Line 20", () => show(["Line 0", "Line 2", "Line 24"]));
  await keeps(page, "Line 20", () => show(["Line 24"]));
});

always("the arrows, Home and End reach every row", async (page, isPlain) => {
  await openChats(page, isPlain);
  await rows(page).first().locator("[data-press]").focus();
  // The row is there before the event is over, or an iPhone wouldn't open a keyboard for what is in it.
  const now = await page.evaluate(() => {
    const press = { key: "End", bubbles: true, cancelable: true };
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", press));
    return document.activeElement?.textContent;
  });
  expect(now).toBe("Tilda and the bakery 999");
  await expect(chat(page, 999)).toBeFocused();
  await expect(chat(page, 999)).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("ArrowUp");
  await expect(chat(page, 998)).toBeFocused();
  await page.keyboard.press("Home");
  await expect(focused(page)).toHaveText("Ada");
  await expect(focused(page)).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("ArrowUp");
  await expect(focused(page)).toHaveText("Ada");
  // Past all rows that there were at the beginning. Whoever holds the key down gets that far.
  for (let press = 0; press < 60; press++) {
    await page.keyboard.press("ArrowDown");
  }
  await expect(chat(page, 60)).toBeFocused();
  await expect(chat(page, 60)).toBeInViewport({ ratio: 1 });
});

test("an arrow passes rows that can't be pressed, and leaves no more than 200", async ({
  page,
}) => {
  await page.goto("/team/index.html");
  const { boxes, arrows } = drawing({
    Notes: screen({ All: column.rest.scrolls({ Note: line.many.high(40)({ Says: text }) }) }),
  });
  await page.evaluate(
    (notes) => {
      const items = Array.from({ length: 5000 }, (_, id) => id);
      const onPress = (): void => undefined;
      // Of the first 500, every 150th can be pressed. Of all others, none can.
      const isUsed = (id: number): boolean => id < 500 && id % 150 === 0;
      const show = (id: number): object => ({
        Says: `Note ${id}`,
        onPress: isUsed(id) ? onPress : null,
      });
      const values = { Note: { items, row: show, shared: undefined } };
      const { playing } = window as unknown as Hatch;
      playing.show({ drawing: notes as never, screen: "Notes", values });
    },
    { boxes, arrows },
  );
  await rows(page).first().locator("[data-press]").focus();
  for (const says of ["Note 150", "Note 300", "Note 450", "Note 450"]) {
    await page.keyboard.press("ArrowDown");
    await expect(focused(page)).toHaveText(says);
    expect(await rows(page).count()).toBeLessThanOrEqual(200);
    await expect(focused(page)).toBeInViewport({ ratio: 1 });
  }
});

always("the row with the focus stays, and so does one with marked words", async (page, isPlain) => {
  await openChats(page, isPlain);
  await complete(page);
  await chat(page, 25).focus();
  await page.evaluate(() => {
    const row = document.querySelector("[aria-posinset='32'] [data-press] > :not([hidden])");
    getSelection()?.selectAllChildren(row as Element);
  });
  const marked = (): Promise<string> => page.evaluate(() => String(getSelection()));
  const before = await marked();
  expect(before).toMatch(/ 31$/);
  await scrollTo(page, 60_000);
  const last = rows(page).last();
  await expect(last).toHaveAttribute("aria-posinset", /^8[23]\d$/, PATIENT);
  await expect(chat(page, 25)).toBeFocused();
  expect(await marked()).toBe(before);
  // Both stand where they would stand among all others. Soon, nothing else is left up there.
  await expect.poll(async () => (await placesIn(page))[2]?.number, PATIENT).toBeGreaterThan(600);
  expect((await placesIn(page)).slice(0, 2)).toMatchObject([
    { number: 25, top: 25 * 82 },
    { number: 31, top: 31 * 82 },
  ]);
  await complete(page);
  // The next arrow goes on from there.
  await page.keyboard.press("ArrowDown");
  await expect(chat(page, 26)).toBeFocused();
  await expect(chat(page, 26)).toBeInViewport({ ratio: 1 });
});

test("Tab comes back to the row that had the focus, or to one that somebody sees", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "Safari's Tab key leaves these out");
  await openChats(page);
  await complete(page);
  const tab = async (): Promise<void> => {
    await button(page, "New").focus();
    await page.keyboard.press("Tab");
  };
  await tab();
  await expect(focused(page)).toHaveText("Ada");
  for (let press = 0; press < 3; press++) {
    await page.keyboard.press("ArrowDown");
  }
  await tab();
  await expect(focused(page)).toHaveText("Dan · 雨の音");
  await button(page, "New").focus();
  await scrollTo(page, 41_037);
  await expect(rows(page).first()).toHaveAttribute("aria-posinset", /^4\d\d$/, PATIENT);
  await tab();
  await expect(focused(page)).toHaveText(/ 50\d$/);
});

test("a screen reader hears which of all chats it is", async ({ page }) => {
  await openChats(page);
  await expect(rows(page).nth(4)).toHaveAttribute("aria-posinset", "5");
  await expect(rows(page).nth(4)).toHaveAttribute("aria-setsize", "1000");
  await draft(page).fill("One more");
  await page.keyboard.press("Enter");
  const places = await placesIn(page);
  expect(places.map(({ number }) => number)).toEqual(places.map((_, at) => at));
  expect(new Set(places.map((place) => place.of))).toEqual(new Set(["1001"]));
  // A list that is there as a whole needs none of that. A browser counts by itself.
  await openChats(page, false, 20);
  expect(await page.locator("[aria-posinset],[aria-setsize]").count()).toBe(0);
});

test("nothing moves when the engine takes over in the middle of 1,000 chats", async ({
  page,
}, info) => {
  // Without the bar of the browser, which fades away after a while.
  const picture = (): Promise<Buffer> =>
    photoOf(page, { clip: { x: 0, y: 0, width: 370, height: 844 } });
  await openPage(page, "chats/1000 chats");
  for (const top of [41_037, 1_000_000]) {
    await scrollTo(page, top);
    const engine = await picture();
    await flip(page);
    await drawnBy(page, "HTML");
    await expectSame(page, info, { html: await picture(), engine });
    await flip(page);
    await drawnBy(page, "Engine");
    expect((await picture()).equals(engine)).toBe(true);
  }
});

test("a list keeps its rows and the focus when night falls", async ({ page }) => {
  await openChats(page);
  await complete(page);
  await scrollTo(page, 41_037);
  await chat(page, 503).focus();
  const before = await seenIn(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await drawn(page);
  expect(await seenIn(page)).toEqual(before);
  await expect(chat(page, 503)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(chat(page, 504)).toBeFocused();
  await complete(page);
  await page.keyboard.press("Enter");
  expect(await rows(page).first().innerText()).toMatch(/ 504$/);
});

/** Serves the chat page with something in it already: its style sheets, and the HTML. */
async function serve(page: Page, head: string, body: string): Promise<void> {
  await page.route("**/chats/index.html*", async (route) => {
    const response = await route.fetch();
    const html = (await response.text())
      .replace("</head>", `${head}</head>`)
      .replace('<div id="app"></div>', `<div id="app" class="qd">${body}</div>`);
    await route.fulfill({ response, body: html });
  });
}

test("the page takes over a list that a build has written", async ({ page }) => {
  const chats = chatsWith(1000);
  const { head, body } = write(
    chats.show(chats.start(), () => undefined),
    look,
  );
  await serve(page, head, body);
  // First without any script: some rows, and a scroll bar for all of them.
  await page.route("**/main.js", (route) => route.abort());
  await page.goto("/chats/index.html?every=0&count=1000");
  const high = (): Promise<number> => list(page).evaluate(({ scrollHeight }) => scrollHeight);
  const before = await high();
  expect(before).toBeGreaterThan(1000 * 82);
  await expect(rows(page)).toHaveCount(24);
  await page.unroute("**/main.js");
  await openChats(page);
  await complete(page);
  expect(await high()).toBe(before);
  await scrollTo(page, 41_037);
  expect((await seenIn(page)).length).toBeGreaterThan(6);
});

test("the page takes over rows from the middle of a list, and puts them where they belong", async ({
  page,
}) => {
  await openChats(page);
  await scrollTo(page, 41_037);
  await expect(rows(page).first()).toHaveAttribute("aria-posinset", /^4\d\d$/, PATIENT);
  const [head, body] = await page.evaluate(() => [
    [...document.querySelectorAll("style[data-qd]")].map((sheet) => sheet.outerHTML).join(""),
    document.querySelector("#app > :not(canvas)")?.outerHTML ?? "",
  ]);
  await serve(page, head ?? "", body ?? "");
  await openChats(page);
  await expect(rows(page).first()).toHaveAttribute("aria-posinset", "1", PATIENT);
  await complete(page);
  const places = await placesIn(page);
  expect(places.filter(({ number, top }) => top !== number * 82)).toEqual([]);
  expect(await list(page).evaluate(({ scrollHeight }) => scrollHeight)).toBeGreaterThan(82_000);
});

always(
  "the second press of a double one doesn't close what the first has opened",
  async (page, isPlain) => {
    await openChats(page, isPlain, 20);
    const dialog = page.getByRole("dialog", { name: "Ask" });
    await button(page, "New").dblclick();
    await expect(dialog).toBeVisible();
    await page.mouse.click(195, 760);
    await expect(dialog).toBeHidden();
  },
);
