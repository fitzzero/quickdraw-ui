// What else a field tells its code: that somebody has pressed Escape in it, and that they have left it.
import { expect, type Page, test } from "playwright/test";
import {
  always,
  answer,
  asInSafari,
  button,
  expectNow,
  field,
  HANDS,
  heard,
  nothing,
  now,
  open,
  pass,
  rowOf,
  set,
  slow,
  WINDOW,
} from "./onward";

test.use({ viewport: WINDOW, hasTouch: true });

const title = "Chat title";
/** Somebody types in the title, and code has nothing new to hear. */
async function type(page: Page): Promise<void> {
  await button(page, "Edit").click();
  await page.keyboard.type("Day walk");
  await expect(field(page, title)).toBeFocused();
  await heard(page);
}
/** What code has heard by now. A browser moves the focus first, and only then calls it a press. */
async function hears(page: Page, wanted: readonly string[]): Promise<void> {
  const all: string[] = [];
  await expect
    .poll(async () => {
      await pass(page);
      all.push(...(await heard(page)));
      return all;
    })
    .toEqual(wanted);
  await pass(page, 100);
  expect([...all, ...(await heard(page))]).toEqual(wanted);
}

always("whoever goes elsewhere has left the field", async (page) => {
  const goes: Readonly<Record<string, () => Promise<unknown>>> = {
    "onto nothing": () => nothing(page).click(),
    "with a finger": () => nothing(page).tap(),
    "into another field": () => field(page, "Find").click(),
    "with Tab": () => page.keyboard.press("Tab"),
    "with a script": () => field(page, title).evaluate((one: HTMLElement) => one.blur()),
  };
  for (const [how, go] of Object.entries(goes)) {
    await type(page);
    await go();
    await test.step(how, () => hears(page, ["left"]));
    // Nobody is called back who has gone on their own.
    await expect(field(page, title)).toBeHidden();
    expect((await now(page)).on, how).not.toBe("Edit");
  }
});

always("a press comes first, and then that somebody has left", async (page) => {
  await type(page);
  await button(page, "Mute").click();
  await hears(page, ["Mute", "left"]);
  // One can take one's time with that. Before the mouse is up again, nobody knows what comes of it.
  await type(page);
  await button(page, "Mute").hover();
  await page.mouse.down();
  await pass(page, 1000);
  expect(await heard(page)).toEqual([]);
  await page.mouse.up();
  await hears(page, ["Mute", "left"]);
});

always("with a finger, nobody leaves a field by pressing a button", async (page) => {
  await type(page);
  await button(page, "Mute").tap();
  await hears(page, ["Mute"]);
  // The keys are still there, and they are still for this field.
  await page.keyboard.type("!");
  await expect(field(page, title)).toHaveValue("Day walk!");
  // Another field is something else.
  await heard(page);
  await field(page, "Find").tap();
  await hears(page, ["left"]);
  await expectNow(page, { on: "Find" });
  // A link is as good as a button here.
  await page.getByRole("link", { name: "Share" }).tap();
  await pass(page);
  await expectNow(page, { on: "Find" });
});

always("a dialog that a finger opens gives the focus back to the field", async (page) => {
  const askFor = async (name: string): Promise<void> => {
    // The menu before it doesn't even take it.
    await button(page, "More", name).tap();
    await expect(button(page, "Ask first")).toBeVisible();
    expect((await now(page)).isField).toBe(true);
    await button(page, "Ask first").tap();
    await expectNow(page, { on: "Why" });
  };
  await type(page);
  await askFor("Cleo");
  await button(page, "No").tap();
  await expectNow(page, { on: title });
  // A press beside it closes it as well.
  await askFor("Cleo");
  await page.touchscreen.tap(5, WINDOW.height - 5);
  await expectNow(page, { on: title });
  // The row goes, and nobody follows it.
  await askFor("Cleo");
  await button(page, "Yes").tap();
  await expect(rowOf(page, "Cleo")).toHaveCount(0);
  await expectNow(page, { on: title });
  expect((await heard(page)).filter((what) => what === "left")).toEqual([]);
  // But whoever wants to type somewhere else can do that.
  await slow(page, Infinity);
  await askFor("Dan");
  await button(page, "Yes").tap();
  await expectNow(page, { on: title });
  await set(page, { people: [{ id: "Ada" }, { id: "Dan", draft: "Dan" }] });
  await expectNow(page, { on: "Name", marked: "Dan" });
});

always("a dialog that somebody opens with Enter gives it back to that field", async (page) => {
  await field(page, "Find").click();
  await page.keyboard.type("Cleo");
  // A screen reader presses something without the focus, and whoever uses it goes on typing.
  await button(page, "Mute").evaluate((one: HTMLElement) => one.click());
  await page.keyboard.press("Enter");
  await expectNow(page, { on: "Why" });
  await button(page, "No").click();
  await expectNow(page, { on: "Find", isField: true });
});

test("a finger is back in the field after a dialog, and a screen reader at the button", async ({
  page,
}) => {
  await page.goto("/chats/index.html");
  const draft = page.getByRole("textbox", { name: "Write a message" });
  const start = page.getByRole("button", { name: "New" });
  const presses = [
    [() => start.tap(), draft],
    [() => start.evaluate((one: HTMLElement) => one.click()), start],
  ] as const;
  for (const [press, back] of presses) {
    await draft.click();
    await press();
    await expect(page.getByRole("textbox", { name: "Chat title" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(back).toBeFocused();
  }
});

always("code hears nothing when the press has taken the field away", async (page) => {
  for (const press of [HANDS["the mouse"], HANDS["a finger"]]) {
    for (const name of ["Save", "Cancel"]) {
      await type(page);
      await press(button(page, name));
      await hears(page, [name]);
      await expectNow(page, { on: "Edit" });
    }
  }
  // Nor when that comes a moment later, because the app asks its server first.
  await type(page);
  await slow(page, Infinity);
  await button(page, "Save").click();
  await hears(page, ["Save"]);
  await expect(field(page, title)).toBeVisible();
  await answer(page);
  await expect(field(page, title)).toBeHidden();
  await hears(page, []);
  // With the keys it's the same: the field goes with the one that somebody presses.
  await slow(page, 0);
  for (const [key, says] of [
    ["Enter", "Enter"],
    ["Escape", "Escape"],
  ] as const) {
    await type(page);
    await page.keyboard.press(key);
    await hears(page, [says]);
  }
});

always("when that has come to nothing, whatever somebody does next says it", async (page) => {
  await type(page);
  // This server never answers.
  await slow(page, Infinity);
  await button(page, "Save").click();
  await pass(page, 3000);
  expect(await heard(page)).toEqual(["Save"]);
  // Whoever goes back into the field hasn't left it.
  await field(page, title).click();
  await hears(page, []);
  await button(page, "Save").click();
  await hears(page, ["Save"]);
  await field(page, "Find").focus();
  await hears(page, ["left"]);
});

always("a field in which nobody can type right now says none of that", async (page) => {
  // The words are on their way to a server, for instance.
  await type(page);
  await set(page, { isOff: true });
  for (const key of ["Enter", "Escape"]) {
    await page.keyboard.press(key);
  }
  await hears(page, []);
  await expectNow(page, { on: title });
  await button(page, "Mute").click();
  await hears(page, ["Mute"]);
  // It's a field like any other again.
  await set(page, { isOff: false });
  await field(page, title).click();
  await page.keyboard.press("Tab");
  await hears(page, ["left"]);
});

always("whatever comes with the field and goes with it belongs to it", async (page) => {
  // A new row brings both. The first one is still there until the server has answered.
  await set(page, { people: [{ id: "Zoe", draft: "Zoe" }] });
  await field(page, "Name").click();
  await slow(page, Infinity);
  await button(page, "Done").click();
  await hears(page, ["Done Zoe"]);
  await answer(page);
  await expect(field(page, "Name")).toBeHidden();
  await hears(page, []);
  // What always stands in a row goes nowhere, however new that is. So whoever presses it has left the field.
  await set(page, { things: ["Tea"] });
  await set(page, { things: ["Tea", "Milk"] });
  for (const thing of ["Tea", "Milk"]) {
    const own = page.getByRole("listitem").nth(thing === "Tea" ? 0 : 1);
    await own.getByRole("textbox").click();
    await own.getByRole("button").click();
    await hears(page, [`Less ${thing}`, `left ${thing}`]);
  }
});

always("a toggle beside the field takes nothing away, so somebody has left it", async (page) => {
  await set(page, { sure: "Cleo" });
  await field(page, "Why").click();
  await page.getByRole("switch").click();
  await hears(page, ["Always", "left why"]);
});

always("the same as in Safari, where a button that one presses has no focus", async (page) => {
  await asInSafari(page);
  await type(page);
  await button(page, "Save").click();
  await hears(page, ["Save"]);
  await expectNow(page, { on: "Edit" });
  await type(page);
  await button(page, "Mute").click();
  await hears(page, ["Mute", "left"]);
});

always("Escape is for the field, and only then for the dialog around it", async (page) => {
  const dialog = page.getByRole("dialog");
  const openIt = async (): Promise<void> => {
    await button(page, "More", "Cleo").click();
    await button(page, "Ask first").click();
    await expect(field(page, "Why")).toBeFocused();
    await heard(page);
  };
  await openIt();
  await page.keyboard.type("Because");
  await page.keyboard.press("Escape");
  await hears(page, ["Escape why"]);
  await expect(field(page, "Why")).toHaveValue("");
  await expectNow(page, { on: "Why" });
  // From anywhere else in there, it closes the dialog. And so it does when code doesn't want to hear it.
  await button(page, "Yes").focus();
  await hears(page, ["left why"]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await hears(page, ["closed"]);
  await expectNow(page, { on: "More", row: "Cleo" });
  await set(page, { listens: false });
  await openIt();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await hears(page, ["closed"]);
  await expect(rowOf(page, "Cleo")).toBeVisible();
});

always(
  "a dialog over the field only borrows the focus, and so does another window",
  async (page) => {
    await type(page);
    await set(page, { sure: "Cleo" });
    await expectNow(page, { on: "Why" });
    await hears(page, []);
    await page.keyboard.type("x");
    await button(page, "No").click();
    await hears(page, ["No"]);
    await expectNow(page, { on: title });
    // No test can go to another window, so this one says what a browser says then.
    await field(page, title).evaluate((one) => {
      one.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    await hears(page, []);
    await expectNow(page, { on: title });
  },
);

test("neither comes while somebody still puts a word together", async ({ page }) => {
  await open(page);
  await type(page);
  const say = (name: "compositionstart" | "compositionend"): Promise<void> =>
    field(page, title).evaluate((one, what) => {
      one.dispatchEvent(new CompositionEvent(what, { bubbles: true }));
    }, name);
  await say("compositionstart");
  // Escape only lets go of the word. Safari says it with the number alone.
  for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
    await field(page, title).evaluate((one, more) => {
      const event = { key: "Escape", bubbles: true, cancelable: true, ...more };
      one.dispatchEvent(new KeyboardEvent("keydown", event));
    }, init);
  }
  await field(page, "Find").focus();
  await pass(page, 1000);
  expect(await heard(page)).toEqual([]);
  await say("compositionend");
  await hears(page, ["left"]);
});

test("a real word out of several keys ends before somebody has left", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome lets a test do that");
  await open(page);
  await button(page, "Edit").click();
  await heard(page);
  const keys = await page.context().newCDPSession(page);
  const text = "にほん";
  await keys.send("Input.imeSetComposition", {
    ...{ text, selectionStart: text.length, selectionEnd: text.length },
  });
  await hears(page, []);
  await button(page, "Mute").click();
  await hears(page, ["Mute", "left"]);
});
