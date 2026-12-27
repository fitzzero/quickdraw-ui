// Whoever goes back to a page is where they were: at the same row, with the same thing in focus, and in the first picture.
import { expect, type Page, test } from "playwright/test";
import { colorsAt, expectSame } from "./pictures";
import {
  always,
  CHATS,
  go,
  link,
  list,
  more,
  open,
  placeOn,
  scrolledTo,
  scrollTo,
  seenIn,
  set,
  shelves,
  standsAt,
  topOf,
  turn,
} from "./place";
import type { Chat } from "./place-app";

type Counted = { pictures: number };
const MORE =
  " who has so much to tell that it takes two lines, or even three on a narrow page like this one";
const OTHERS = CHATS.map((_, k) => ({ id: `Chat ${1000 + k}` }));

test.use({ viewport: { width: 900, height: 600 } });
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});

always(
  "one is at the same row again, with the same thing in focus, in the first picture",
  async (page) => {
    await scrollTo(list(page), 4321);
    const [[id, cut], before] = [await topOf(page), await page.screenshot()];
    expect(cut).toBeGreaterThan(5);
    const own = more(page, "Chat 68");
    await own.focus();
    const place = await placeOn(page);
    await go(page, "Chat");
    await expect(list(page)).toHaveCount(0);
    await go(page, "Chats", place);
    await expect(own).toBeFocused();
    await page.waitForTimeout(200);
    expect(await topOf(page)).toEqual([id, cut]);
    // It never was anywhere else.
    await expect.poll(async () => (await seenIn(page)).length).toBeGreaterThan(3);
    expect(new Set(await seenIn(page))).toEqual(new Set([4321]));
    // Nobody had the focus in the first picture.
    await own.blur();
    await expectSame(page, test.info(), { html: before, engine: await page.screenshot() });
  },
);

always("it's the same row, whatever has come, gone or grown meanwhile", async (page) => {
  await scrollTo(list(page), 4321);
  const [id, cut] = await topOf(page);
  const at = CHATS.findIndex((one) => one.id === id);
  const [next, last] = [CHATS[at + 1]?.id ?? "", CHATS[at - 1]?.id ?? ""];
  const [below, above] = [await standsAt(page, next), await standsAt(page, last)];
  const place = await placeOn(page);
  const comeBack = async (chats: readonly Chat[]): Promise<void> => {
    await go(page, "Chat");
    await set(page, chats);
    await go(page, "Chats", place);
  };
  const others = Array.from({ length: 7 }, (_, k) => ({ id: `Chat ${900 + k}` }));
  const isLong = CHATS.map((one, k) => (k <= at ? { ...one, more: MORE } : one));
  for (const chats of [CHATS, [...others, ...CHATS], CHATS.slice(20), isLong]) {
    await comeBack(chats);
    expect(await topOf(page)).toEqual([id, cut]);
  }
  // It's gone itself. Then the next one is where it was, and without all of those, the one before it.
  await comeBack(CHATS.filter((_, k) => k !== at));
  expect(await standsAt(page, next)).toBe(below);
  await comeBack(CHATS.filter((_, k) => k < at || k > at + 40));
  expect(await standsAt(page, last)).toBe(above);
  // When nobody is left whom one knows, it's as far down as it was.
  await comeBack(CHATS.map((_, k) => ({ id: `Chat ${1000 + k}` })));
  expect(await scrolledTo(list(page))).toBe(4321);
  await comeBack(others);
  expect(await scrolledTo(list(page))).toBe(0);
});

always(
  "a long list begins with the right rows, and the one with the focus is there",
  async (page) => {
    const all = Array.from({ length: 3000 }, (_, k) => ({ id: `Chat ${k}` }));
    await set(page, all);
    await go(page, "Long");
    await more(page, "Chat 5").focus();
    await scrollTo(list(page), 100_013);
    const top = await topOf(page);
    const place = await placeOn(page);
    await go(page, "Chat");
    await set(page, [{ id: "Chat 9000" }, ...all]);
    await go(page, "Long", place);
    expect(await topOf(page)).toEqual(top);
    await expect(more(page, "Chat 5")).toBeFocused();
    // What one sees is all there, and it isn't the whole list.
    const { length } = await list(page).evaluate((view) => {
      const { top: from, bottom } = view.getBoundingClientRect();
      return [...view.querySelectorAll(".r")].filter((row) => {
        const rect = row.getBoundingClientRect();
        return rect.bottom > from && rect.top < bottom;
      });
    });
    expect(length).toBeGreaterThanOrEqual(7);
    expect(await list(page).locator(".r").count()).toBeLessThanOrEqual(201);
    expect(new Set(await seenIn(page)).size).toBeLessThanOrEqual(1);
  },
);

for (const [after, isThere] of [
  [0, true],
  [100, true],
  [3000, false],
] as const) {
  always(`the rows come ${after} milliseconds later`, async (page) => {
    await scrollTo(list(page), 4321);
    const top = await topOf(page);
    const place = await placeOn(page);
    await go(page, "Chat");
    await set(page, undefined);
    await go(page, "Chats", place);
    await expect(list(page).getByText("Chat 0")).toHaveCount(0);
    await page.waitForTimeout(after);
    await set(page, CHATS);
    await page.waitForTimeout(100);
    expect(await topOf(page)).toEqual(isThere ? top : ["Chat 0", expect.any(Number)]);
    expect(await scrolledTo(list(page))).toBe(isThere ? 4321 : 0);
  });
}

const HANDS: Readonly<Record<string, (page: Page) => Promise<void>>> = {
  "turns the wheel": async (page) => {
    await page.mouse.move(500, 300);
    await page.mouse.wheel(0, 40);
  },
  "presses something": (page) => page.mouse.click(500, 500),
  "uses a key": (page) => page.keyboard.press("Tab"),
};
for (const [does, hand] of Object.entries(HANDS)) {
  always(`nothing moves any more once somebody ${does}`, async (page) => {
    await scrollTo(list(page), 4321);
    const place = await placeOn(page);
    await go(page, "Chat");
    await set(page, undefined);
    await go(page, "Chats", place);
    await hand(page);
    // The browser says it a bit later.
    await page.waitForTimeout(50);
    await set(page, CHATS);
    await page.waitForTimeout(100);
    expect(await scrolledTo(list(page))).toBeLessThan(100);
  });
}

always(
  "whoever goes on before the rows are there finds the same place the next time",
  async (page) => {
    await scrollTo(list(page), 4321);
    const top = await topOf(page);
    const place = await placeOn(page);
    await go(page, "Chat");
    await set(page, undefined);
    await go(page, "Chats", place);
    // A swipe to the side is how one goes back, and it can end only here.
    await page.mouse.move(500, 300);
    await page.mouse.wheel(40, 0);
    await page.waitForTimeout(50);
    expect((await placeOn(page)).views).toEqual(place.views);
    await set(page, CHATS);
    expect(await topOf(page)).toEqual(top);
  },
);

test("the browser can go back, and forward again", async ({ page }) => {
  await open(page, false);
  await scrollTo(list(page), 4321);
  await more(page, "Chat 68").focus();
  await link(page, "Long");
  await expect(page.getByRole("heading", { name: "All chats" })).toBeFocused();
  await scrollTo(list(page), 2222);
  const second = await topOf(page);
  await link(page, "Chat");
  await page.goBack();
  expect(await topOf(page)).toEqual(second);
  await page.goBack();
  await expect(more(page, "Chat 68")).toBeFocused();
  expect(await scrolledTo(list(page))).toBe(4321);
  await page.goForward();
  expect(await topOf(page)).toEqual(second);
});

always("whoever scrolls right after that isn't taken back", async (page) => {
  await scrollTo(list(page), 4321);
  const place = await placeOn(page);
  await go(page, "Chat");
  await go(page, "Chats", place);
  // As with a scroll bar. No browser says that a hand did it.
  await scrollTo(list(page), 1000);
  await set(page, [...CHATS]);
  expect(await scrolledTo(list(page))).toBe(1000);
});

always("what every page borrows stands where it stood", async (page) => {
  await scrollTo(shelves(page), 700);
  await scrollTo(list(page), 4321);
  const { views } = await placeOn(page);
  expect(views.map(({ box }) => box)).toEqual([["Frame.Sidebar.Places"], ["Chats.Main.List"]]);
  await go(page, "Long");
  expect(await scrolledTo(shelves(page))).toBe(700);
  expect(await scrolledTo(list(page))).toBe(0);
  // It's in the place, too. So an app can hand over whichever part of it belongs to a page.
  const { views: next } = await placeOn(page);
  expect(next.map(({ box }) => box)).toEqual([["Frame.Sidebar.Places"]]);
  await go(page, "Chats", { views: [] });
  expect(await scrolledTo(shelves(page))).toBe(0);
});

always("a new page begins at its start, and its title has the focus", async (page) => {
  await scrollTo(list(page), 4321);
  await more(page, "Chat 68").click();
  await go(page, "Long");
  expect(await scrolledTo(list(page))).toBe(0);
  const title = page.getByRole("heading", { name: "All chats" });
  await expect(title).toBeFocused();
  // Nobody gets there with Tab.
  await title.blur();
  await expect(title).not.toHaveAttribute("tabindex");
  // One that can be pressed stays where Tab finds it.
  await go(page, "Chat");
  const pressed = page.getByRole("button", { name: "One chat" });
  await expect(pressed).toBeFocused();
  await pressed.blur();
  await expect(pressed).toHaveAttribute("tabindex", "0");
  // A dialog that is open has it already.
  await go(page, "Long");
  await go(page, "Asking");
  await expect(page.getByRole("button", { name: "Yes" })).toBeFocused();
});

always("only whoever uses the keyboard sees a ring around the title", async (page) => {
  const ringOf = async (name: string): Promise<string> => {
    const title = page.getByRole("heading", { name });
    await expect(title).toBeFocused();
    return title.evaluate((one) => getComputedStyle(one).outlineStyle);
  };
  // Nobody has pressed anything yet, on one page after the other.
  await go(page, "Chat");
  await go(page, "Long");
  expect(await ringOf("All chats")).toBe("none");
  await page.keyboard.press("Tab");
  await go(page, "Chats");
  expect(await ringOf("Your chats")).toBe("solid");
  await more(page, "Chat 2").click();
  await go(page, "Long");
  expect(await ringOf("All chats")).toBe("none");
});

always("the same page stays as it is, until it's about something else", async (page) => {
  await go(page, "Long");
  await scrollTo(shelves(page), 700);
  await scrollTo(list(page), 4321);
  const own = more(page, "Chat 75");
  await own.focus();
  const top = await topOf(page);
  await set(page, [{ id: "Chat 900" }, ...CHATS]);
  expect(await topOf(page)).toEqual(top);
  await expect(own).toBeFocused();
  // The sidebar still has the same rows, so that's the same list as before. The other one isn't.
  await go(page, "Long", "start", { chats: OTHERS });
  expect(await scrolledTo(shelves(page))).toBe(700);
  expect(await scrolledTo(list(page))).toBe(0);
  // No title says anything new, so it's the last one that one sees.
  await expect(page.getByRole("heading", { name: "All chats" })).toBeFocused();
  // Whoever types goes on with it.
  const field = page.getByRole("textbox", { name: "Find a lamp" });
  await field.focus();
  await go(page, "Long", "start");
  await expect(field).toBeFocused();
});

always(
  "a page with a state of its own begins anew, and stays when its window gets narrow",
  async (page) => {
    await go(page, "Own");
    await expect(page.getByRole("main").getByRole("link")).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("heading", { name: "Your chats" })).toBeVisible();
    await scrollTo(shelves(page), 700);
    await scrollTo(list(page), 4321);
    const own = more(page, "Chat 68");
    await own.focus();
    const top = await topOf(page);
    await turn(page, true);
    await expect(shelves(page)).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("heading", { name: "Your chats" })).toBeVisible();
    expect(await topOf(page)).toEqual(top);
    await expect(own).toBeFocused();
    await turn(page, false);
    await expect(shelves(page)).toBeVisible();
    expect(await topOf(page)).toEqual(top);
    await expect(own).toBeFocused();

    // Nobody gets a focus that they haven't had.
    await own.blur();
    await turn(page, true);
    await expect(shelves(page)).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BODY");
    await turn(page, false);
    // When somebody is on the page and its narrow screen has no new title, the last one gets it.
    await shelves(page).getByRole("link").first().focus();
    await turn(page, true);
    await expect(page.getByRole("heading", { name: "Your chats" })).toBeFocused();
    await turn(page, false);

    await scrollTo(shelves(page), 700);
    await go(page, "Own", undefined, { chats: OTHERS });
    expect(await scrolledTo(shelves(page))).toBe(700);
    expect(await scrolledTo(list(page))).toBe(0);
    await expect(own).toHaveCount(0);
  },
);

always("whoever was typing goes on where they stopped", async (page) => {
  const field = page.getByRole("textbox", { name: "Find a lamp" });
  await field.click();
  await page.keyboard.type("la");
  const place = await placeOn(page);
  // It's in the sidebar, so it's on the next page, too.
  await go(page, "Chat");
  await expect(field).toBeFocused();
  await page.keyboard.type("m");
  await expect(field).toHaveValue("lam");
  await page.getByRole("button", { name: "Back" }).click();
  await go(page, "Chats", place);
  await expect(field).toBeFocused();
  await page.keyboard.type("p");
  await expect(field).toHaveValue("lamp");
});

always("a place that can't be one is left out", async (page) => {
  const places: readonly unknown[] = [
    ...["", 5, null, [], {}, { views: 5 }, { views: [null, 5, {}, { box: 5 }], focus: 5 }],
    { views: [{ box: ["Chats.Main.List"], by: "far", sees: 5 }], focus: ["Chats.Gone", 7] },
    { views: [{ box: ["Chats.Gone"], by: 50, sees: [] }], focus: ["Chats.Main.List.Row", {}] },
    { views: [{ box: ["Chats.Main.List", "Chat 7"], by: 50, sees: [[["Nowhere"], 5]] }] },
  ];
  for (const place of places) {
    await go(page, "Chat");
    await go(page, "Chats", place);
    expect(await scrolledTo(list(page))).toBe(0);
    await expect(page.getByRole("heading", { name: "Your chats" })).toBeFocused();
  }
});

test("whoever is elsewhere on a page around this one stays there", async ({ page }) => {
  await open(page, false);
  await page.evaluate(() => document.body.prepend(document.createElement("input")));
  const outside = page.locator("body > input");
  await outside.focus();
  await go(page, "Chat");
  await expect(page.getByText("Hello")).toBeVisible();
  await expect(outside).toBeFocused();
});

/** What the page lies on. */
const groundOf = async (page: Page): Promise<string | undefined> => {
  const [color] = await colorsAt(page, await page.screenshot(), [[896, 596]]);
  return color;
};
always("a page can bring a skin of its own", async (page) => {
  const isDrawn = await page.locator("canvas").isVisible();
  await scrollTo(list(page), 4321);
  const place = await placeOn(page);
  // From the bones to a look, it takes another program. Until that is ready, the browser draws.
  await go(page, "Chat", undefined, { skin: "red" });
  expect(await groundOf(page)).toBe("#ff0000");
  await expect(page.locator("canvas")).toBeVisible({ visible: isDrawn });
  expect(await groundOf(page)).toBe("#ff0000");
  await go(page, "Chats", place, { skin: "blue" });
  expect(await groundOf(page)).toBe("#0000ff");
  expect(await scrolledTo(list(page))).toBe(4321);
  // It stays on, also for the next page, until another one comes. On the same page, everything glides there.
  await go(page, "Long");
  expect(await groundOf(page)).toBe("#0000ff");
  await go(page, "Long", undefined, { skin: "red" });
  await expect.poll(() => groundOf(page)).toBe("#ff0000");
});

test("going back is one picture, with another skin, too", async ({ page }) => {
  await page.addInitScript(() => {
    // Every picture begins with that.
    const { prototype } = WebGL2RenderingContext;
    const begin = prototype.viewport;
    Object.assign(window, { pictures: 0 });
    prototype.viewport = function first(...sizes): void {
      (window as unknown as Counted).pictures++;
      begin.apply(this, sizes);
    };
  });
  await open(page, false);
  const pictures = async (what: () => Promise<void>): Promise<number> => {
    const now = (): Promise<number> => page.evaluate(() => (window as unknown as Counted).pictures);
    await page.waitForTimeout(100);
    const before = await now();
    await what();
    await page.waitForTimeout(300);
    return (await now()) - before;
  };
  await scrollTo(list(page), 4321);
  await more(page, "Chat 68").focus();
  const place = await placeOn(page);
  expect(await pictures(() => go(page, "Chat"))).toBe(1);
  expect(await pictures(() => go(page, "Chats", place))).toBe(1);
  // The first look needs another program, and that one is there from then on.
  await go(page, "Chat", undefined, { skin: "red" });
  await expect(page.locator("canvas")).toBeVisible();
  expect(await pictures(() => go(page, "Chats", place, { skin: "blue" }))).toBe(1);
  expect(await scrolledTo(list(page))).toBe(4321);
});
