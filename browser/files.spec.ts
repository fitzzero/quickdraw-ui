// What somebody does to give files to a page, and what code gets. In which window they choose them is the browser's own, and no test sees that.
// So these say when it's asked to open one, and what becomes of all that comes out of it, or falls onto the page.
import { expect, type Page, test } from "playwright/test";
import { bringAxe, wrongOn } from "./axe";
import { costs, countIn, NOTHING, rests } from "./counts";
import {
  always,
  BILL,
  BOAT,
  Dragged,
  expectHeard,
  FOLDER,
  HARBOUR,
  LABEL,
  note,
  open,
  papers,
  PHONE,
  photo,
  play,
  RED,
  SCAN,
  set,
  SIZE,
  UNKNOWN,
  wear,
} from "./files";
import { typeDay } from "./picked";
import { colorsAt, photoOf } from "./pictures";
import { WAYS } from "./translating";
import { focus, quiet } from "./waits";

test.use({ viewport: SIZE });

always("code gets what somebody chooses, as often as they do", async (page) => {
  await photo(page).setInputFiles(BOAT);
  await expectHeard(page, ["photo boat.png (one)"]);
  // The same once more, such as after a server has said no. A browser that still had it there would say nothing.
  await expect(photo(page)).toHaveValue("");
  await photo(page).setInputFiles(BOAT);
  await expectHeard(page, ["photo boat.png (one)"]);
  await papers(page).setInputFiles([BILL, BOAT]);
  await expectHeard(page, ["papers bill.pdf (three), boat.png (one)"]);
});

always("a photo can stand on the page before any server has it", async (page) => {
  await set(page, { isShown: true });
  await photo(page).setInputFiles(RED);
  const seen = page.getByRole("img", { name: "Your photo" });
  await expect(seen).toBeVisible();
  const { x = 0, y = 0 } = (await seen.boundingBox()) ?? {};
  const middle = [[Math.round(x) + 20, Math.round(y) + 20]] as const;
  await expect.poll(async () => colorsAt(page, await photoOf(page), middle)).toEqual(["#ff0000"]);
});

always("several come at once only where code wants that", async (page) => {
  await expect(photo(page)).not.toHaveAttribute("multiple");
  await expect(papers(page)).toHaveAttribute("multiple");
  await set(page, { several: false });
  await expect(papers(page)).not.toHaveAttribute("multiple");
  const both = await Dragged.take(page, BILL, BOAT);
  await both.dropOn(papers(page));
  await expectHeard(page, ["papers bill.pdf (three)"]);
  await set(page, { several: true });
  await expect(papers(page)).toHaveAttribute("multiple");
  await both.dropOn(papers(page));
  await expectHeard(page, ["papers bill.pdf (three), boat.png (one)"]);
});

always("a press anywhere in it opens a window, and so do the keys and its label", async (page) => {
  /** What somebody could choose in the window that opens, or nothing when none does. */
  const opens = async (act: () => Promise<void>): Promise<string> => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), act()]);
    return chooser.isMultiple() ? "several" : "one";
  };
  const { width = 0, height = 0 } = (await photo(page).boundingBox()) ?? {};
  expect(height).toBe(120);
  for (const position of [undefined, { x: 3, y: 3 }, { x: width - 3, y: height - 3 }]) {
    expect(await opens(() => photo(page).click(position && { position }))).toBe("one");
  }
  expect(await opens(() => papers(page).click())).toBe("several");
  expect(await opens(() => page.getByText(LABEL).click())).toBe("one");
  for (const key of ["Enter", " "]) {
    await focus(papers(page));
    expect(await opens(() => page.keyboard.press(key))).toBe("several");
  }
  await expect(papers(page)).toBeFocused();
  await expectHeard(page, []);
});

always("for a picture, only pictures come through, whatever somebody drops", async (page) => {
  await expect(photo(page)).toHaveAttribute("accept", "image/*");
  await expect(papers(page)).not.toHaveAttribute("accept");
  // In the window of a browser, somebody can ask for all files, too.
  await photo(page).setInputFiles(BILL);
  await expectHeard(page, []);
  await expect(photo(page)).toHaveValue("");
  await (await Dragged.take(page, BILL, HARBOUR, BOAT)).dropOn(photo(page));
  await expectHeard(page, ["photo harbour.jpg (two)"]);
  await (await Dragged.take(page, UNKNOWN, PHONE)).dropOn(photo(page));
  await expectHeard(page, ["photo IMG_0042.HEIC (four)"]);
  await (await Dragged.take(page, SCAN)).dropOn(photo(page));
  await expectHeard(page, ["photo deck.TIF (six)"]);
  await (await Dragged.take(page, UNKNOWN, BILL)).dropOn(photo(page));
  await expectHeard(page, []);
  await (await Dragged.take(page, UNKNOWN, BILL)).dropOn(papers(page));
  await expectHeard(page, ["papers boat (five), bill.pdf (three)"]);
});

always("a folder is no file, and what lies beside it comes through", async (page) => {
  await (await Dragged.take(page, FOLDER, BILL)).dropOn(papers(page));
  await expectHeard(page, ["papers bill.pdf (three)"]);
  expect(await (await Dragged.take(page, FOLDER)).dropOn(papers(page))).toEqual({
    ...{ isOurs: true, effect: "copy" },
  });
  await expectHeard(page, []);
});

always("whoever is in the middle of a year has it said before the photo", async (page, name) => {
  const since = page.getByLabel("Yours since", { exact: true });
  await focus(since);
  await typeDay(page, name, "03", "12", "27");
  await expectHeard(page, []);
  await (await Dragged.take(page, BOAT)).dropOn(photo(page));
  // Firefox has no day before all of its year is there.
  const day = name === "firefox" ? [] : ["since 0027-03-12"];
  await expectHeard(page, [...day, "photo boat.png (one)"]);
  await expect(since).toBeFocused();
});

always("all of a field takes what somebody drops, up to its edges", async (page) => {
  const held = await Dragged.take(page, BOAT);
  const places = { middle: [0.5, 0.5], left: [0.01, 0.5], right: [0.99, 0.5], top: [0.5, 0.02] };
  for (const [name, [across = 0, down = 0]] of Object.entries(places)) {
    const came = await held.dropOn(photo(page), [across, down]);
    expect(came, name).toEqual({ isOurs: true, effect: "copy" });
    await expectHeard(page, ["photo boat.png (one)"]);
  }
});

always(
  "whoever misses the field stays on the page, with all that they have typed",
  async (page) => {
    await note(page).fill("She needs new paint");
    const held = await Dragged.take(page, BOAT);
    // A browser would show the file in the place of the page, and that would be gone.
    const none = { isOurs: true, effect: "none" };
    const save = page.getByRole("button", { name: "Save" });
    for (const beside of [page.getByText(LABEL), note(page), save]) {
      expect(await held.dropOn(beside)).toEqual(none);
    }
    await set(page, { isOff: true });
    await expect(photo(page)).toBeDisabled();
    expect((await held.dropOn(photo(page))).effect).toBe("none");
    await expectHeard(page, []);
    await expect(note(page)).toHaveValue("She needs new paint");
    // Words that somebody drags are none of ours: a browser puts them into a field by itself.
    const words = await Dragged.take(page, "and a mast");
    expect((await words.dropOn(note(page))).isOurs).toBe(false);
    expect((await words.dropOn(photo(page))).isOurs).toBe(false);
    await expectHeard(page, []);
  },
);

for (const where of ["the page", "the window"] as const) {
  always(`an app that takes files on all of ${where} still gets them`, async (page) => {
    // It has begun to listen before our page or after it, and says nothing but that it takes them.
    await page.evaluate((isPage) => {
      for (const name of ["dragover", "drop"]) {
        (isPage ? document : window).addEventListener(name, (event) => event.preventDefault());
      }
    }, where === "the page");
    const held = await Dragged.take(page, BOAT);
    expect(await held.dropOn(note(page))).toEqual({ isOurs: true, effect: "" });
    // But one that falls onto a field is for that.
    expect(await held.dropOn(photo(page))).toEqual({ isOurs: true, effect: "copy" });
    await expectHeard(page, ["photo boat.png (one)"]);
  });
}

/** What one sees once nothing moves any more. */
async function lookOf(page: Page): Promise<string> {
  await quiet(page);
  return (await photoOf(page)).toString("base64");
}
test("the field under the files looks as if the mouse were on it, and no other one does", async ({
  page,
}) => {
  await open(page, false);
  await wear(page, "office");
  await page.mouse.move(SIZE.width - 1, SIZE.height - 1);
  const look = (): Promise<string> => lookOf(page);
  const before = await look();
  const held = await Dragged.take(page, BOAT);
  await held.over(photo(page));
  const over = await look();
  expect(over).not.toBe(before);
  await held.over(note(page));
  expect(await look()).toBe(before);
  // It looks just as with a mouse.
  await photo(page).hover();
  expect(await look()).toBe(over);
  await page.mouse.move(SIZE.width - 1, SIZE.height - 1);
  expect(await look()).toBe(before);
  // Out of the window, or taken back with Escape.
  await held.over(photo(page));
  expect(await look()).toBe(over);
  await held.out(photo(page));
  expect(await look()).toBe(before);
  // And whatever changes on the page meanwhile, it stays like that for as long as the hand is there.
  await held.over(photo(page));
  await set(page, { note: "She needs new paint" });
  await expect(note(page)).toHaveValue("She needs new paint");
  await set(page, { note: "" });
  await expect(note(page)).toHaveValue("");
  expect(await look()).toBe(over);
  await held.dropOn(photo(page));
  await expectHeard(page, ["photo boat.png (one)"]);
  expect(await look()).toBe(before);
  await set(page, { isOff: true });
  await expect(photo(page)).toBeDisabled();
  const off = await look();
  await held.over(photo(page));
  expect(await look()).toBe(off);
});

test("a field that leans toward the mouse does so toward files as well", async ({ page }) => {
  await open(page, false);
  await wear(page, "leaning");
  const { x = 0, y = 0, width = 0, height = 0 } = (await photo(page).boundingBox()) ?? {};
  const held = await Dragged.take(page, BOAT);
  const all = new Set<string>();
  for (const across of [0.1, 0.9]) {
    const [right, down] = [Math.round(x + width * across), Math.round(y + height / 2)];
    await page.mouse.move(right, down);
    const leans = await lookOf(page);
    all.add(leans);
    // The mouse was somewhere else before it came back with a file, and no browser says where it is now.
    await page.mouse.move(SIZE.width - 1, SIZE.height - 1);
    // The field itself still goes back, so this says where that is on the page.
    await held.over(page.locator("#app"), [right / SIZE.width, down / SIZE.height]);
    expect(await lookOf(page)).toBe(leans);
    await held.out(photo(page));
  }
  expect(all.size).toBe(2);
});

test("files on their way over a page cost nothing, but for the color of a field below them", async ({
  page,
}) => {
  await countIn(page);
  await open(page, false);
  await rests(page);
  const held = await Dragged.take(page, BOAT);
  const [over, beside] = [photo(page), note(page)];
  // In the bones, a field looks the same below a hand. And a browser says some twenty times in a second where that is.
  const along = async (): Promise<void> => {
    for (const right of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      await held.over(beside, [right, 0.5]);
      await held.over(over, [right, 0.5]);
    }
  };
  await costs(page, along, NOTHING);
  // Nor does it cost anything that code gets them, as long as it changes nothing.
  await costs(page, () => held.dropOn(over), NOTHING);
  await costs(page, () => over.setInputFiles(BOAT), NOTHING);
  // In another look, a color comes and goes, as with a mouse. Then nothing moves, wherever in the field the hand is.
  await wear(page, "office");
  await held.over(over);
  await rests(page);
  await costs(page, () => held.over(over, [0.2, 0.3]), NOTHING);
  await held.over(beside);
  await rests(page);
  await costs(page, () => held.over(beside, [0.2, 0.3]), NOTHING);
});

always("each row has a field of its own", async (page) => {
  await set(page, { crew: ["Ada", "Ben"] });
  const passes = page.getByLabel("Passport", { exact: true });
  await expect(passes).toHaveCount(2);
  await passes.last().setInputFiles(BOAT);
  await expectHeard(page, ["Ben boat.png (one)"]);
  await (await Dragged.take(page, HARBOUR)).dropOn(passes.first());
  await expectHeard(page, ["Ada harbour.jpg (two)"]);
  await set(page, { crew: ["Cleo", "Ada", "Ben"] });
  await expect(passes).toHaveCount(3);
  await passes.first().setInputFiles(BOAT);
  await expectHeard(page, ["Cleo boat.png (one)"]);
  // When that of somebody goes, they are still there. But they aren't at the one of somebody else, where Enter would open a window.
  await focus(passes.last());
  await set(page, { crew: ["Cleo", "Ada"] });
  await expect(passes).toHaveCount(2);
  await expect(page.locator("#app :focus")).toHaveCount(1);
  await expect(page.locator("#app input:focus")).toHaveCount(0);
});

always("nobody scrolls after a row that goes elsewhere once it has its file", async (page) => {
  const crew = Array.from({ length: 30 }, (_, k) => `Sailor ${k + 1}`);
  await set(page, { crew });
  const list = page.locator(".v").filter({ hasText: "Sailor 2" });
  const passes = page.getByLabel("Passport", { exact: true });
  await passes.first().click({ trial: true });
  await focus(passes.first());
  await passes.first().setInputFiles(BOAT);
  await expectHeard(page, ["Sailor 1 boat.png (one)"]);
  await set(page, { crew: [...crew.slice(1), "Sailor 1"] });
  await expect(passes.last()).toBeFocused();
  await quiet(page);
  expect(await list.evaluate((one) => one.scrollTop)).toBe(0);
});

always("a menu that opens for a file stands at the row of that", async (page) => {
  await set(page, { crew: ["Ada", "Ben", "Cleo"], checks: true });
  const passes = page.getByLabel("Passport", { exact: true });
  const { y = 0, height = 0 } = (await passes.nth(1).boundingBox()) ?? {};
  await (await Dragged.take(page, BOAT)).dropOn(passes.nth(1));
  const menu = page.getByRole("button", { name: "That's them" });
  await expect(menu).toBeVisible();
  await expect.poll(async () => (await menu.boundingBox())?.y).toBeGreaterThan(y + height / 2);
  expect((await menu.boundingBox())?.y).toBeLessThan(y + height * 2);
  // Nobody types in that field, so from there, all arrows lead into the menu.
  await focus(passes.nth(1));
  await page.keyboard.press("ArrowUp");
  await expect(menu).toBeFocused();
});

always("the focus waits for a field that is off, and is back in it after that", async (page) => {
  // An app turns it off while the files are on their way to its server.
  await focus(photo(page));
  await photo(page).setInputFiles(BOAT);
  await set(page, { isOff: true });
  await expect(photo(page)).toBeDisabled();
  await expect(photo(page).locator("..")).toBeFocused();
  await set(page, { isOff: false });
  await expect(photo(page)).toBeFocused();
  await expectHeard(page, ["photo boat.png (one)"]);
});

always(
  "a field that comes with a press has the focus, but one for words goes first",
  async (page) => {
    const plan = page.getByRole("button", { name: "Choose a plan" });
    const called = page.getByRole("textbox", { name: "What is it called?" });
    const add = async (hasNames: boolean): Promise<void> => {
      await set(page, { plan: ["none"], hasNames });
      await focus(page.getByRole("button", { name: "Add a plan" }));
      await page.keyboard.press("Enter");
      await expect(plan).toBeVisible();
    };
    // With the next Enter, it opens a window.
    await add(false);
    await expect(plan).toBeFocused();
    // Whoever can type does that first, also when an app has to ask its server for that field.
    await set(page, { plan: ["one", "named"] });
    await expect(called).toBeFocused();
    await add(true);
    await expect(called).toBeFocused();
  },
);

always("what opens after a photo has the focus, and gives it back", async (page) => {
  await set(page, { isAsking: true });
  await focus(photo(page));
  await photo(page).setInputFiles(BOAT);
  const ask = page.getByRole("dialog");
  await expect(ask).toBeVisible();
  await expect(ask.locator(":focus")).toHaveCount(1);
  // Nobody gets to what lies below it, not with a file either.
  const held = await Dragged.take(page, HARBOUR);
  expect(await held.dropOn(photo(page), [0.5, 0.05])).toEqual({ isOurs: true, effect: "none" });
  await ask.getByLabel("Another one").setInputFiles(HARBOUR);
  await expectHeard(page, ["photo boat.png (one)", "other harbour.jpg (two)"]);
  await page.keyboard.press("Escape");
  await expect(ask).toBeHidden();
  await expect(photo(page)).toBeFocused();
  // Whoever was typing when they dropped one goes on there.
  await focus(note(page));
  await held.dropOn(photo(page), [0.5, 0.05]);
  await expect(ask).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ask).toBeHidden();
  await expect(note(page)).toBeFocused();
});

always("one hears what it's for, and what is wrong with it", async (page) => {
  await bringAxe(page);
  expect(await wrongOn(page)).toEqual([]);
  // One reads that in the field, so one hears it as well.
  await expect(photo(page)).toHaveAccessibleDescription("Choose a picture, or drop one here");
  // Without a label, it's the name.
  await expect(papers(page)).toHaveAccessibleName("Add files");
  await expect(papers(page)).toHaveAccessibleDescription("");
  await set(page, { wrong: true });
  await expect(photo(page)).toHaveAccessibleDescription("That's too large.");
  await expect(photo(page)).toHaveAttribute("aria-invalid", "true");
  expect(await wrongOn(page)).toEqual([]);
  await set(page, { wrong: false, asks: "Add another one" });
  await expect(page.getByLabel("Add another one")).toHaveAttribute("type", "file");
});

always("one gets through all of them with the keyboard, and sees where one is", async (page) => {
  await focus(photo(page));
  await page.keyboard.press("Tab");
  await expect(papers(page)).toBeFocused();
  await expect(papers(page)).toHaveCSS("outline-style", "solid");
  await expect(papers(page)).toHaveCSS("opacity", "1");
  // What a browser says in there, such as "No file chosen", would stand over our words.
  await expect(papers(page)).toHaveCSS("font-size", "0px");
  await page.keyboard.press("Tab");
  await expect(note(page)).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(papers(page)).toBeFocused();
});

always("somebody can change the drawing while its page is open", async (page) => {
  await note(page).fill("She needs new paint");
  await focus(photo(page));
  const before = await photo(page).elementHandle();
  await set(page, { isChanged: true });
  await expect(photo(page)).not.toHaveAttribute("accept");
  expect(await photo(page).evaluate((now, one) => now === one, before)).toBe(true);
  await expect(photo(page)).toBeFocused();
  await photo(page).setInputFiles(BILL);
  await expectHeard(page, ["photo bill.pdf (three)"]);
  // The words that stood there are no file, and nobody sees them any more.
  const other = page.getByLabel("A few words about it", { exact: true });
  await expect(other).toHaveAttribute("type", "file");
  await expect(other).toHaveValue("");
  await other.setInputFiles([BOAT]);
  await expectHeard(page, ["note boat.png (one)"]);
  await set(page, { isChanged: false });
  await expect(note(page)).toHaveValue("She needs new paint");
});

for (const isPlain of [false, true]) {
  const who = `drawn by the ${isPlain ? "browser" : "engine"}`;
  test(`what somebody chooses before the script comes is what code hears first (${who})`, async ({
    page,
  }) => {
    await open(page, isPlain, { isAhead: true, start: { crew: ["Ada"] } });
    // All that has ever stood there.
    const said = await photo(page).evaluateHandle((one) => {
      const read = one.nextElementSibling as Element;
      const all = new Set([read.textContent]);
      const what = { subtree: true, childList: true, characterData: true };
      new MutationObserver(() => all.add(read.textContent)).observe(read, what);
      return all;
    });
    await photo(page).setInputFiles(BOAT);
    await papers(page).setInputFiles([BILL, HARBOUR]);
    await page.getByLabel("Passport", { exact: true }).setInputFiles(BILL);
    await play(page, isPlain);
    // The last one is no picture. And nobody ever reads there where a file lies on somebody's computer.
    await expectHeard(page, ["photo boat.png (one)", "papers bill.pdf (three), harbour.jpg (two)"]);
    expect(await said.evaluate((all) => [...all])).toEqual(["Choose a picture, or drop one here"]);
    await expect(photo(page)).toHaveValue("");
    await photo(page).setInputFiles(BOAT);
    await expectHeard(page, ["photo boat.png (one)"]);
  });
}

for (const [how, translate] of Object.entries(WAYS)) {
  test(`a page that somebody translates ${how} takes files as before`, async ({ page }) => {
    await open(page, false);
    await page.evaluate(translate);
    await expect(page.locator("canvas")).toBeHidden();
    const field = page.locator("input[type=file]").first();
    await expect(field.locator("+ *")).toHaveText("«Choose a picture, or drop one here»");
    await field.setInputFiles(BOAT);
    await (await Dragged.take(page, HARBOUR)).dropOn(field);
    await expectHeard(page, ["photo boat.png (one)", "photo harbour.jpg (two)"]);
    await expect(field.locator("+ *")).toHaveText("«Choose a picture, or drop one here»");
  });
}

/** What the field for a photo asks a browser for that says this about itself. */
const asksOn = async (page: Page, isAhead: boolean): Promise<string | null> => {
  await open(page, true, { isAhead });
  if (isAhead) {
    // No build knows which phone somebody has.
    await expect(photo(page)).toHaveAttribute("accept", "image/*");
    await play(page, true);
  }
  await photo(page).setInputFiles(BILL);
  await photo(page).setInputFiles(BOAT);
  await expectHeard(page, ["photo boat.png (one)"]);
  return photo(page).getAttribute("accept");
};
const PHONES = {
  "Chrome on Android": [
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/161.0.0.0 Mobile Safari/537.36",
    "image/*,android/allowCamera",
  ],
  "Firefox on Android": [
    "Mozilla/5.0 (Android 16; Mobile; rv:162.0) Gecko/162.0 Firefox/162.0",
    "image/*",
  ],
  "Safari on an iPhone": [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1",
    "image/*",
  ],
} as const;
for (const [name, [userAgent, asks]] of Object.entries(PHONES)) {
  test.describe(name, () => {
    test.use({ userAgent });
    for (const isAhead of [false, true]) {
      test(`a phone offers its camera (${name}${isAhead ? ", on a page that was there first" : ""})`, async ({
        page,
      }) => {
        expect(await asksOn(page, isAhead)).toBe(asks);
      });
    }
  });
}
