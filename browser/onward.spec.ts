// The focus goes where one goes on: whoever presses "Rename" can type, and after "Save" the keyboard is back there.
import { expect, type Page, test } from "playwright/test";
import type { Setter, State as Members } from "../demo/members/screen";
import { costs, countIn, PICTURE, rests } from "./counts";
import type { App } from "./onward-app";
import {
  always,
  answer,
  asInSafari,
  button,
  expectNow,
  field,
  handsOf,
  HANDS,
  nothing,
  now,
  open,
  pass,
  rowOf,
  set,
  slow,
  WINDOW,
} from "./onward";

type Hatch = Window & { set: Setter<Members> };
type Desk = Window & { readonly app: App };

test.use({ viewport: WINDOW, hasTouch: true });

// --- the demo page: a title, and names in a list

/** Opens the page with a server that takes so many milliseconds for each answer. */
async function openMembers(page: Page, after = 0): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  page.on("console", (message) => expect.soft(message.text()).not.toMatch(/^Members/));
  await page.clock.install();
  await page.goto(`/members/index.html?after=${after}`);
  await expect(page.locator("canvas")).toBeVisible();
}

for (const hand of handsOf) {
  const press = HANDS[hand];
  const isKeys = hand === "the keyboard";
  for (const after of [0, 300]) {
    test(`there and back with ${hand}, with an answer after ${after} ms`, async ({ page }) => {
      await openMembers(page, after);
      await press(button(page, "Rename", "Cleo"));
      await pass(page, after);
      const typing = { on: "Name", isField: true, marked: "Cleo" };
      await expectNow(page, typing);
      await page.keyboard.type("Cleopatra");
      await press(button(page, "Save"));
      await pass(page, after);
      // Nobody sees a ring there, unless they use the keyboard.
      const back = { on: "Rename", row: "Cleopatra", hasRing: isKeys };
      await expectNow(page, back);
      // From there, it goes on with the keys. And what somebody takes back is the same way.
      await page.keyboard.press("Enter");
      await pass(page, after);
      await expectNow(page, { ...typing, marked: "Cleopatra" });
      await press(button(page, "Cancel"));
      await pass(page, after);
      await expectNow(page, back);
      // The title has no buttons for that. Enter on a phone is a key on the screen, so a finger has pressed it.
      await press(button(page, "Edit"));
      await pass(page, after);
      await expectNow(page, { on: "Chat title", marked: "Night walk" });
      await page.keyboard.type("Day walk");
      await page.keyboard.press("Enter");
      await pass(page, after);
      await expectNow(page, { on: "Edit", hasRing: hand !== "a finger" });
      await expect(page.getByRole("heading")).toHaveText("Day walk");
      await press(button(page, "Edit"));
      await pass(page, after);
      await expectNow(page, { on: "Chat title", marked: "Day walk" });
      await page.keyboard.type("Never mind");
      await page.keyboard.press("Escape");
      await pass(page, after);
      await expectNow(page, { on: "Edit", hasRing: true });
      await expect(page.getByRole("heading")).toHaveText("Day walk");
    });
  }
  test(`after three seconds nothing is an answer to ${hand} any more`, async ({ page }) => {
    await openMembers(page, 3000);
    await press(button(page, "Rename", "Cleo"));
    await pass(page, 3000);
    await expect(field(page, "Name")).toBeVisible();
    // It's still in the same row, although "Rename" is gone.
    await expectNow(page, { isField: false, row: "Cleo", hasRing: false });
    await field(page, "Name").focus();
    await press(button(page, "Save"));
    await pass(page, 3000);
    await expect(button(page, "Rename", "Cleo")).toBeVisible();
    await expectNow(page, { on: "a box", row: "Cleo", hasRing: false });
  });
}

test("the first letter replaces all words, and an arrow keeps them", async ({ page }) => {
  await openMembers(page);
  await button(page, "Rename", "Ada").click();
  await page.keyboard.type("E");
  await expect(field(page, "Name")).toHaveValue("E");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("m");
  await expect(field(page, "Name")).toHaveValue("Adam");
});

test("everything is right before the event of a press is over", async ({ page }) => {
  await openMembers(page);
  // An iPhone opens its keyboard only for a field that gets the focus while somebody presses.
  const seen = await page.evaluate(() => {
    const press = (name: string): string | null | undefined => {
      const all = [...document.querySelectorAll("button")].filter((one) => one.checkVisibility());
      all.find((one) => one.textContent === name)?.click();
      const { activeElement: one } = document;
      return one?.getAttribute("aria-label") ?? one?.textContent;
    };
    return ["Edit", "Rename", "Save"].map(press);
  });
  expect(seen).toEqual(["Chat title", "Name", "Rename"]);
});

test("somebody else takes away a row while one types in it, and nobody else gets the words", async ({
  page,
}) => {
  await openMembers(page);
  const remove = (name: string): Promise<void> =>
    page.evaluate((who) => {
      (window as unknown as Hatch).set(({ people }) => ({
        people: people.filter((one) => one.name !== who),
      }));
    }, name);
  const view = page.getByRole("group", { name: "People" });
  await view.evaluate((one) => one.scrollTo(0, 77));
  for (const [name, next] of [
    ["Dan", "Ella"],
    ["Leo", "Kira"],
  ] as const) {
    await button(page, "Rename", name).click();
    await page.keyboard.type(name);
    const before = await view.evaluate(({ scrollTop }) => scrollTop);
    await remove(name);
    await pass(page);
    // The row that is next has it, and nothing in there. So whoever goes on typing presses nothing.
    await expectNow(page, { on: "a box", row: next, hasRing: false });
    const [after = 0, most = 0] = await view.evaluate(
      ({ scrollTop, scrollHeight, clientHeight }) => [scrollTop, scrollHeight - clientHeight],
    );
    expect(after).toBe(Math.min(before, most));
    await page.keyboard.type(" x");
    await page.keyboard.press("Enter");
    await pass(page);
    await expect(field(page, "Name")).toHaveCount(0);
  }
  await expect(page.getByRole("listitem")).toHaveCount(10);
});

// --- everything else that can go or come

always("nobody is called back who has gone on in the meantime", async (page) => {
  await slow(page, Infinity);
  const goes: Readonly<Record<string, () => Promise<unknown>>> = {
    "presses somewhere": () => nothing(page).click(),
    "presses something else": () => button(page, "Mute").click(),
    "uses a key": () => page.keyboard.press("Shift"),
    "turns the wheel": async () => {
      await page.mouse.move(200, 400);
      await page.mouse.wheel(0, 30);
      await page.waitForTimeout(100);
    },
  };
  for (const [what, go] of Object.entries(goes)) {
    await button(page, "Edit").click();
    await go();
    await answer(page);
    await expect(field(page, "Chat title"), what).toBeVisible();
    expect((await now(page)).isField, what).toBe(false);
    await set(page, { is: "shown" });
  }
});

always("whoever presses a button that stays is still there, whatever it brings", async (page) => {
  // A press on this one also brings the field.
  await button(page, "Mute").evaluate((one) => {
    const { app } = window as unknown as Desk;
    one.addEventListener("click", () => app.set({ is: "changing", draft: "Night walk" }));
  });
  for (const press of Object.values(HANDS)) {
    await press(button(page, "Mute"));
    await expect(field(page, "Chat title")).toBeVisible();
    await expectNow(page, { on: "Mute" });
    await set(page, { is: "shown" });
  }
});

always("a field that somebody else brings takes the focus from nobody", async (page) => {
  await set(page, { is: "changing", draft: "Night walk" });
  await expectNow(page, { on: "nothing" });
  await set(page, { is: "shown" });
  await button(page, "Mute").focus();
  await set(page, { is: "changing" });
  await expectNow(page, { on: "Mute" });
  // Not even from something that goes for it.
  await set(page, { is: "shown" });
  await button(page, "Edit").focus();
  await set(page, { is: "changing" });
  await expectNow(page, { on: "a box", hasRing: false });
  await page.keyboard.press("Tab");
  expect((await now(page)).on).not.toBe("nothing");
});

always(
  "a field gets it wherever it comes, and before it whatever comes right there",
  async (page) => {
    await slow(page, 300);
    // "Save" comes where "Edit" was, and the field a bit further down. "Find" was there before.
    await button(page, "Edit").click();
    await pass(page, 300);
    await expectNow(page, { on: "Chat title", marked: "Night walk" });
    // Before "Edit", there is a link now. But that isn't what somebody has pressed to get there.
    await button(page, "Cancel").click();
    await pass(page, 300);
    await expectNow(page, { on: "Edit", hasRing: false });
    // Enter goes the same way back, although nothing that one can use has come where the field was.
    await button(page, "Edit").click();
    await pass(page, 300);
    await expectNow(page, { on: "Chat title" });
    await page.keyboard.press("Enter");
    await pass(page, 300);
    await expectNow(page, { on: "Edit", hasRing: true });
    // First there is only a button to stop it all, and then the field.
    await slow(page, Infinity);
    await set(page, { canStop: true });
    await button(page, "Edit").click();
    await expectNow(page, { on: "Stop" });
    await answer(page);
    await expectNow(page, { on: "Chat title", marked: "Night walk" });
  },
);

always("the words of a field can come a moment later as well", async (page) => {
  await button(page, "Edit").click();
  await set(page, { draft: "Night walk by the lake" });
  await expectNow(page, { marked: "Night walk by the lake" });
  // From the first letter on, it's their own.
  await page.keyboard.press("End");
  await set(page, { draft: "Night walk by the sea" });
  await expectNow(page, { marked: "" });
});

always("in a field with many lines, one goes on at the end", async (page) => {
  await set(page, { things: ["Tea"] });
  await button(page, "Write").click();
  const note = field(page, "Note");
  await expect(note).toBeFocused();
  // Nobody wants to lose a whole letter with the first key.
  await page.keyboard.type("!");
  await expect(note).toHaveValue("Tea is out.\nMilk as well.!");
  await page.keyboard.press("Escape");
  await expectNow(page, { on: "Write", hasRing: true });
});

always("a menu leads to the field, and gives the focus back without one", async (page) => {
  await HANDS["the keyboard"](button(page, "More", "Cleo"));
  await expectNow(page, { on: "Rename" });
  await page.keyboard.press("Enter");
  await expectNow(page, { on: "Name", marked: "Cleo" });
  await button(page, "Done").click();
  await expectNow(page, { on: "More", row: "Cleo", hasRing: false });
  // Also when it comes after the menu has given it back.
  await slow(page, 300);
  await button(page, "More", "Dan").click();
  await button(page, "Rename").click();
  await pass(page, 300);
  await expectNow(page, { on: "Name", marked: "Dan" });
});

always(
  "a new row with a field in it has it, and one that only comes into sight doesn't",
  async (page) => {
    // An app can change its page several times for one press, in any order.
    for (const closesLast of [false, true]) {
      const people = [..."ABCDEFGH"].map((id) => ({ id }));
      await set(page, { closesLast, people });
      await HANDS["the keyboard"](button(page, "More", "A"));
      await button(page, "Add one").press("Enter");
      await expectNow(page, { on: "Name", marked: "Zoe" });
      await expect(field(page, "Name")).toBeInViewport({ ratio: 1 });
    }
    // Of a long list, only the rows around those that one sees are there. Somebody types in all that come up now.
    const some = Array.from({ length: 400 }, (_, at) => `P${at}`);
    await set(page, {
      people: some.map((id, at) => ({ id, ...(at > 200 && { draft: id }) })),
    });
    await expect(field(page, "Name")).toHaveCount(0);
    await HANDS["the keyboard"](button(page, "More", "P0"));
    await button(page, "Turn around").press("Enter");
    await expect(field(page, "Name").first()).toBeVisible();
    await expectNow(page, { on: "More", row: "P0" });
  },
);

always("a dialog that asks first goes back to the list, and not nowhere", async (page) => {
  const askFor = async (name: string): Promise<void> => {
    await HANDS["the keyboard"](button(page, "More", name));
    await button(page, "Ask first").press("Enter");
    await expectNow(page, { on: "Why" });
  };
  await askFor("Cleo");
  await button(page, "No").press("Enter");
  await expectNow(page, { on: "More", row: "Cleo", hasRing: true });
  // The row goes with the dialog, or a moment later.
  for (const [after, name, next] of [
    [0, "Cleo", "Dan"],
    [300, "Hugo", "Gia"],
  ] as const) {
    await slow(page, after);
    await askFor(name);
    await button(page, "Yes").press("Enter");
    await pass(page, after);
    await expect(rowOf(page, name)).toHaveCount(0);
    await expectNow(page, { on: "More", row: next, hasRing: true });
  }
});

always("a dialog that came along with the page leaves it there when it closes", async (page) => {
  await set(page, { things: ["Tea"] });
  // Whatever somebody has pressed by then is on another page.
  await button(page, "Less").click();
  await set(page, { things: [], sure: "Cleo" });
  await expectNow(page, { on: "Why" });
  await button(page, "No").click();
  await expectNow(page, { on: "a box", hasRing: false });
});

always("the last one goes, and what comes in place of the list has it", async (page) => {
  await set(page, { people: [{ id: "Ada" }] });
  await button(page, "Remove", "Ada").click();
  await expectNow(page, { on: "Add", hasRing: false });
  await button(page, "Add").click();
  await expectNow(page, { on: "Name", marked: "Zoe" });
});

always("without anything to go on with, it waits right there", async (page) => {
  await set(page, { news: true });
  for (const press of [HANDS["the mouse"], HANDS["the keyboard"]]) {
    await press(button(page, "Dismiss"));
    await expectNow(page, { on: "a box", hasRing: false });
    // It's what stands behind it. A screen reader says what is in there, and Tab goes on from there.
    const words = (): Promise<string | null | undefined> =>
      page.evaluate(() => document.activeElement?.textContent);
    expect(await words()).toBe("Night walk");
    // It stays there when others change something. Some browsers only look with their next picture.
    await set(page, { thanks: true, people: [{ id: "Ada" }] });
    await page.waitForTimeout(100);
    expect(await words()).toBe("Night walk");
    await set(page, { thanks: false, news: true });
  }
  // Nothing of that stays behind.
  await button(page, "Mute").focus();
  expect(await page.locator('[tabindex="-1"]:not(.v,dialog),[style*="outline"]').count()).toBe(0);
});

always("whatever is there again has it again", async (page) => {
  // Or the field would close as soon as somebody goes on to "Save".
  await set(page, { listens: false });
  await button(page, "Edit").click();
  await slow(page, Infinity);
  await HANDS["the keyboard"](button(page, "Save"));
  await set(page, { is: "saving" });
  await expectNow(page, { on: "a box", hasRing: false });
  // The server has said no.
  await set(page, { is: "changing" });
  await expectNow(page, { on: "Save", hasRing: true });
});

always(
  "a button that is off for a while has it again, and else one is right beside it",
  async (page) => {
    await set(page, { things: ["Tea"] });
    const say = field(page, "One more");
    const press = async (): Promise<void> => {
      await say.click();
      await page.keyboard.type("Milk");
      // Enter would send it.
      await page.keyboard.press("Shift+Enter");
      await page.keyboard.type("and more");
      await HANDS["the keyboard"](button(page, "Send"));
    };
    await press();
    await expect(button(page, "Send")).toBeDisabled();
    await expect(say).toHaveValue("");
    // Some browsers only take it away with their next picture.
    await page.waitForTimeout(100);
    await expectNow(page, { on: "a box", hasRing: false });
    await page.keyboard.press("Tab");
    await expect(say).toBeFocused();
    // Now the server says no after a moment, and everything is as before.
    await slow(page, Infinity);
    await press();
    await set(page, { say: "" });
    await expect(button(page, "Send")).toBeDisabled();
    await set(page, { say: "Milk" });
    await expectNow(page, { on: "Send", hasRing: true });
  },
);

always("another page keeps it at its beginning while the rest of it comes in", async (page) => {
  await button(page, "Mute").focus();
  await set(page, { step: 1 });
  await expectNow(page, { on: "a box" });
  await set(page, { draft: "me@example.com" });
  await page.waitForTimeout(100);
  await expectNow(page, { on: "a box" });
});

always("a menu stays with whoever is in it, wherever others have put its row", async (page) => {
  await HANDS["the keyboard"](button(page, "More", "Cleo"));
  await expectNow(page, { on: "Rename" });
  const others = [..."ABCDEFGH"].map((id) => ({ id }));
  await set(page, { people: [...others, { id: "Cleo" }] });
  await page.waitForTimeout(100);
  await expect(rowOf(page, "Cleo").locator(":scope>*")).not.toBeInViewport();
  await expectNow(page, { on: "Rename" });
  await page.keyboard.press("Enter");
  await expectNow(page, { on: "Name", marked: "Cleo" });
  await expect(field(page, "Name")).toBeInViewport({ ratio: 1 });
});

always("as in Safari, where a button that one presses has no focus", async (page) => {
  await asInSafari(page);
  await button(page, "Edit").click();
  await expectNow(page, { on: "Chat title", marked: "Night walk" });
  await button(page, "Save").click();
  await expectNow(page, { on: "Edit", hasRing: false });
  await button(page, "Remove", "Cleo").click();
  await expectNow(page, { on: "Remove", row: "Dan", hasRing: false });
  await button(page, "More", "Dan").click();
  await button(page, "Rename").click();
  await expectNow(page, { on: "Name", marked: "Dan" });
});

always(
  "in a shadow root as well, and whoever types in the app around it stays there",
  async (page) => {
    await page.evaluate(() => {
      const own = document.createElement("input");
      own.setAttribute("aria-label", "Somewhere else");
      document.body.append(own);
      (window as unknown as Desk).app.moveIn();
    });
    await button(page, "Edit").click();
    await expectNow(page, { on: "Chat title", marked: "Night walk" });
    await button(page, "Save").click();
    await expectNow(page, { on: "Edit", hasRing: false });
    await button(page, "Remove", "Cleo").click();
    await expectNow(page, { on: "Remove", row: "Dan" });
    // Others change the page meanwhile, also what lies on top of it.
    await set(page, { sure: "Dan" });
    await expectNow(page, { on: "Why" });
    await field(page, "Somewhere else").focus();
    for (const change of [{ why: "x" }, { sure: null }, { people: [] }]) {
      await set(page, change);
      await expectNow(page, { on: "Somewhere else" });
    }
  },
);

always("one sees where one goes on", async (page) => {
  await set(page, { step: 1 });
  await button(page, "Next").click();
  await expectNow(page, { on: "Mail" });
  await expect(field(page, "Mail")).toBeInViewport({ ratio: 1 });
  await button(page, "Back").click();
  await expectNow(page, { on: "Next" });
  await expect(button(page, "Next")).toBeInViewport({ ratio: 1 });
});

test("a row that gets it on its way glides on, and nothing scrolls for that", async ({ page }) => {
  await open(page);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  const list = page.locator(".v").first();
  await list.evaluate((one) => one.scrollTo(0, 30));
  await page.clock.runFor(500);
  const topOf = async (name: string): Promise<number> =>
    (await rowOf(page, name).locator(":scope>*").boundingBox())?.y ?? Number.NaN;
  const [start, end] = [await topOf("Dan"), await topOf("Cleo")];
  await button(page, "Remove", "Cleo").press("Enter");
  await expectNow(page, { on: "Remove", row: "Dan" });
  const tops = [start];
  for (let time = 0; time < 3; time++) {
    await page.clock.runFor(60);
    tops.push(await topOf("Dan"));
  }
  // Each time, it's nearer to its place, and not there yet.
  expect(tops).toEqual([...new Set(tops)].sort((one, other) => other - one));
  expect(tops.at(-1)).toBeGreaterThan(end + 1);
  await page.clock.runFor(300);
  expect(await topOf("Dan")).toBeCloseTo(end, 0);
  expect(await list.evaluate(({ scrollTop }) => scrollTop)).toBe(30);
});

test("whoever goes on in a field costs one picture, and so does the way back", async ({ page }) => {
  await countIn(page);
  // The rows below one that goes would glide otherwise.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/members/index.html?shipped");
  await expect(page.locator("canvas")).toBeVisible();
  // With the keyboard, because a button that the mouse holds down is a picture as well.
  const press = (key: string) => (): Promise<void> => page.keyboard.press(key);
  await page.getByRole("button", { name: "Rename" }).nth(2).focus();
  await rests(page);
  await costs(page, press("Enter"), PICTURE);
  await expect(page.getByRole("textbox", { name: "Name" })).toBeFocused();
  await costs(page, press("Escape"), PICTURE);
  await expect(page.getByRole("button", { name: "Rename" }).nth(2)).toBeFocused();
  // Its row goes, and the next one has the focus.
  await page.getByRole("button", { name: "Remove" }).nth(2).focus();
  await rests(page);
  await costs(page, press("Enter"), PICTURE);
  await expect(page.getByRole("button", { name: "Remove" }).nth(2)).toBeFocused();
});

test("a key that somebody holds down has pressed once", async ({ page }) => {
  await openMembers(page);
  await button(page, "Rename", "Ada").focus();
  for (let time = 0; time < 4; time++) {
    await page.keyboard.down("Enter");
  }
  await page.keyboard.up("Enter");
  await expectNow(page, { on: "Name", marked: "Ada" });
  // The next one is a new one.
  await page.keyboard.press("Enter");
  await expectNow(page, { on: "Rename", row: "Ada", hasRing: true });
});
