// Whoever has sent something goes on in the same field: with a finger they never leave it, and else they are back there. The
// same on the page of a chat is in talk-send.spec.ts.
import { expect, type Page, test } from "playwright/test";
import {
  always,
  answer,
  asInSafari,
  button,
  expectNow,
  field,
  HANDS,
  set,
  slow,
  WINDOW,
} from "./onward";
import { nothingFor } from "./waits";

test.use({ viewport: WINDOW, hasTouch: true });

/** Somebody has written something, and is still in the field. */
async function say(page: Page, words: string): Promise<void> {
  await field(page, "One more").click();
  await page.keyboard.type(words);
  await expect(field(page, "One more")).toHaveValue(words);
}
/** How somebody gets to "Send" from the field. "Keep" stands in between. */
const SENDS = {
  "the mouse": (page: Page) => button(page, "Send").click(),
  "a finger": (page: Page) => button(page, "Send").tap(),
  "the keyboard": async (page: Page) => {
    for (const key of ["Tab", "Tab", "Enter"]) {
      await page.keyboard.press(key);
    }
  },
} as const;
/** They can write the next one, and that stays so. Some browsers only take the focus away with their next picture. */
async function expectNext(page: Page): Promise<void> {
  await expect(field(page, "One more")).toHaveValue("");
  await expectNow(page, { on: "One more", isField: true });
  await nothingFor(page, 100);
  await expectNow(page, { on: "One more", isField: true });
}

always("whoever has sent something goes on in the same field, and in no new one", async (page) => {
  await set(page, { things: ["Tea"] });
  // Each time, a row comes as well, and there is a field in it.
  for (const send of Object.values(SENDS)) {
    await say(page, "Milk");
    await send(page);
    await expectNext(page);
  }
  await expect(page.getByRole("listitem")).toHaveCount(4);
  // The server can also take a moment for it.
  await slow(page, Infinity);
  await say(page, "Milk");
  await button(page, "Send").click();
  await expectNow(page, { on: "Send" });
  await answer(page);
  await expectNext(page);
  // And the button can go with the words.
  for (const after of [0, Infinity]) {
    await slow(page, after);
    await say(page, "Milk");
    await button(page, "Keep").click();
    await answer(page);
    await expect(button(page, "Keep")).toBeHidden();
    await expectNext(page);
  }
  await expect(page.getByRole("listitem")).toHaveCount(7);
});

always("a word that takes several keys is over once somebody has sent it", async (page) => {
  await set(page, { things: ["Tea"] });
  for (const send of [SENDS["the mouse"], SENDS["a finger"]]) {
    await say(page, "にほん");
    // The keys of a phone stay where they are, so no browser says that this word is finished.
    await field(page, "One more").evaluate((one) => {
      one.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    });
    await send(page);
    await expectNext(page);
  }
});

always("nobody else is called back to a field that is empty by now", async (page) => {
  await set(page, { things: ["Tea"] });
  // Before "Send", they have pressed something else. So they don't come from the field.
  await say(page, "Milk");
  await button(page, "Less").first().click();
  await button(page, "Send").click();
  await expect(field(page, "One more")).toHaveValue("");
  await nothingFor(page, 100);
  await expectNow(page, { on: "a box", hasRing: false });
  // The answer comes when they do something else already.
  await slow(page, Infinity);
  await say(page, "Bread");
  await button(page, "Send").click();
  await button(page, "Less").first().click();
  await answer(page);
  await expect(field(page, "One more")).toHaveValue("");
  await expectNow(page, { on: "Less" });
  // Somebody else has closed the field that they were in. So they don't come from there, also when it's there again, and empty.
  await slow(page, 0);
  await set(page, { things: [] });
  await button(page, "Edit").click();
  await page.keyboard.type("Day walk");
  await set(page, { is: "shown" });
  await expectNow(page, { on: "Night walk", hasRing: false });
  await HANDS["the keyboard"](button(page, "Mute"));
  await set(page, { is: "changing", draft: "" });
  await expect(field(page, "Chat title")).toBeVisible();
  await expectNow(page, { on: "Mute" });
});

always("whoever presses twice has done nothing else", async (page) => {
  await set(page, { things: ["Tea"] });
  // The second one is on a button that is off by then. A browser takes the focus away for that, whoever has it.
  const send = button(page, "Send");
  await say(page, "Milk");
  await send.dblclick();
  await expectNext(page);
  await say(page, "Milk");
  await send.tap();
  await send.tap({ force: true });
  await expectNext(page);
  // The same while the server has it.
  for (const press of [HANDS["the mouse"], HANDS["a finger"]]) {
    await slow(page, Infinity);
    await say(page, "Milk");
    await press(send);
    await set(page, { isSending: true });
    await (press === HANDS["the mouse"] ? send.click({ force: true }) : send.tap({ force: true }));
    await answer(page);
    await expectNext(page);
    await set(page, { isSending: false });
    await slow(page, 0);
  }
  // Or it has said no, and somebody tries once more. In Safari, a button that one presses has no focus.
  await asInSafari(page);
  await slow(page, Infinity);
  await say(page, "Milk");
  await send.click();
  await set(page, { isSending: true });
  await set(page, { isSending: false });
  await slow(page, 0);
  await send.click();
  await expectNext(page);
});

always(
  "a form that keeps its words has the button again, and until then it waits",
  async (page) => {
    await set(page, { things: ["Tea"] });
    await slow(page, Infinity);
    await say(page, "Milk");
    await SENDS["the keyboard"](page);
    await set(page, { isSending: true });
    await expect(button(page, "Send")).toBeDisabled();
    await nothingFor(page, 100);
    await expectNow(page, { on: "a box", hasRing: false });
    await set(page, { isSending: false });
    await expectNow(page, { on: "Send", hasRing: true });
    await page.keyboard.press("Enter");
    await set(page, { isSending: true });
    await expectNow(page, { on: "a box" });
    await page.keyboard.press("Tab");
    await expect(field(page, "One more")).toBeFocused();
  },
);

always(
  "a field that comes right where one has pressed is nearer than an empty one",
  async (page) => {
    // Somebody has found a name, and renames it. After that, nobody looks for anything any more.
    await field(page, "Find").click();
    await page.keyboard.type("Cleo");
    await button(page, "More", "Cleo").tap();
    await button(page, "Rename").tap();
    await expect(field(page, "Find")).toHaveValue("");
    await expectNow(page, { on: "Name", marked: "Cleo" });
    // The words of a small field go into a large one.
    await set(page, { things: ["Tea"] });
    for (const press of [HANDS["the mouse"], HANDS["a finger"]]) {
      await say(page, "Milk");
      await press(button(page, "Write"));
      await expect(field(page, "One more")).toHaveValue("");
      await expectNow(page, { on: "Note", isField: true });
      await page.keyboard.press("Escape");
      await expectNow(page, { on: "Write" });
    }
  },
);

test("a finger on a row that one can press takes the focus from no field", async ({ page }) => {
  await page.goto("/chats/index.html");
  const [draft, rows] = [
    page.getByRole("textbox", { name: "Write a message" }),
    page.locator("[data-press]"),
  ];
  await expect(rows.first()).toContainText("Ada");
  await draft.tap();
  await page.keyboard.type("Hel");
  // The press goes on as always: this one goes to the top.
  await page.getByText("Cleo").first().tap();
  await expect(rows.first()).toContainText("Cleo");
  await page.keyboard.type("lo");
  await expect(draft).toHaveValue("Hello");
  await expect(draft).toBeFocused();
  // With the mouse, one goes there.
  await page.getByText("Ada").first().click();
  await expect(rows.first()).toBeFocused();
});
