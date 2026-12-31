// What somebody does with a day, a time and a color, and what code hears of it. What a device opens for them is the browser's own, and no
// test sees that. So these say when it's asked to open, and what becomes of all that somebody types. What one reads there stands in
// picked-read.spec.ts.
import { expect, type Locator, type Page, test } from "playwright/test";
import { bringAxe, wrongOn } from "./axe";
import {
  always,
  at,
  born,
  expectHeard,
  expectRead,
  expectSilence,
  ink,
  LABEL,
  name,
  open,
  set,
  SIZE,
  start,
  typeDay,
} from "./picked";
import type { App } from "./picked-app";
import { focus, quiet } from "./waits";

test.use({ viewport: SIZE });

always("code hears of a day once, when all of it is there", async (page, browserName) => {
  await focus(start(page));
  // The browser shows the parts that one can type.
  await expectRead(start(page), "the browser's own");
  await typeDay(page, browserName, "03", "12");
  await expectSilence(page);
  // After each digit of the year, some browsers have a whole day: in the year 2, then 20, then 202.
  await typeDay(page, browserName, ...(browserName === "webkit" ? ["", "2027"] : ["2027"]));
  await expectHeard(page, ["start 2027-03-12"]);
  await expect(start(page)).toBeFocused();
  await focus(name(page));
  await expectHeard(page, ["start left"]);
  await expectRead(start(page), "March 12, 2027");
});

always("half of a day tells code nothing, and it stays where it is", async (page, browserName) => {
  await focus(born(page));
  await typeDay(page, browserName, "03", "12");
  await focus(name(page));
  await expectHeard(page, ["born left"]);
  // Nobody else has any words for that. They are as pale as a hint, or one would take it for a whole one.
  await expectRead(born(page), "the browser's own");
  const inkOf = (field: Locator): Promise<string> =>
    field.evaluate((one) => getComputedStyle(one).getPropertyValue("--ink"));
  const pale = await inkOf(start(page));
  expect(await inkOf(born(page))).toBe(pale);
  await set(page, { start: "2027-03-12" });
  await expect.poll(() => inkOf(start(page))).not.toBe(pale);
  await set(page, { start: "" });
  await expectRead(start(page), "Choose a day (hint)");
  await set(page, { name: "Ada" });
  await expect(name(page)).toHaveValue("Ada");
  await expectRead(born(page), "the browser's own");
  // Something has been there before, so code hears once that it's gone.
  await set(page, { start: "2027-03-12" });
  await expectRead(start(page), "March 12, 2027");
  await focus(start(page));
  await page.keyboard.press("Backspace");
  await expectHeard(page, ["start "]);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Backspace");
  await expectSilence(page);
});

always(
  "whoever takes back a year that was never whole has chosen nothing",
  async (page, browserName) => {
    await focus(start(page));
    await typeDay(page, browserName, "03", "12", "20");
    await page.keyboard.press("Backspace");
    await expectSilence(page);
    await page.keyboard.type("2027");
    await expectHeard(page, ["start 2027-03-12"]);
    await page.keyboard.press("Backspace");
    await expectHeard(page, ["start "]);
  },
);

always("whoever goes on from the middle of a year means it", async (page, browserName) => {
  await focus(start(page));
  await typeDay(page, browserName, "03", "12", "27");
  await expectSilence(page);
  await expect(start(page)).toBeFocused();
  if (browserName === "firefox") {
    // It has no day before all of its year is there.
    return;
  }
  await page.keyboard.press("Enter");
  await expectHeard(page, ["start 0027-03-12", "start enter 0027-03-12"]);
  await page.keyboard.press("Backspace");
  await expectHeard(page, ["start "]);
  await page.keyboard.type("28");
  await expectSilence(page);
  await page.getByRole("button", { name: "Save" }).click();
  await expectHeard(page, ["start 0028-03-12", "save 0028-03-12", "start left"]);
  // And the same without any press, whether they go to something else or to nothing.
  const ways = { "29": () => focus(name(page)), "31": () => start(page).blur() };
  for (const [year, leave] of Object.entries(ways)) {
    await set(page, { start: "" });
    await focus(start(page));
    await typeDay(page, browserName, "03", "12", year);
    await expectSilence(page);
    await leave();
    await expectHeard(page, [`start 00${year}-03-12`, "start left"]);
  }
});

always("a color can be black at first, and nobody hears of one that nobody chose", async (page) => {
  await expectSilence(page);
  await expectRead(ink(page), "Choose a color (hint)");
  // A browser says nothing when somebody chooses what is in there already. So that's no black, and nobody looks for this gray.
  await expect(ink(page)).toHaveValue("#807f7f");
  await ink(page).fill("#000000");
  await expectHeard(page, ["ink #000000"]);
  await expectRead(ink(page), "#000000");
  await ink(page).fill("#2155c4");
  await expectHeard(page, ["ink #2155c4"]);
  await expectRead(ink(page), "#2155c4");
  // With the focus as well, because nobody types there.
  await focus(ink(page));
  await expectRead(ink(page), "#2155c4");
  // And code can take it back.
  await set(page, { ink: "" });
  await expectRead(ink(page), "Choose a color (hint)");
  // Whatever else code gives is none, and a color in large letters is the same one.
  await set(page, { ink: "red" });
  await expectRead(ink(page), "Choose a color (hint)");
  await set(page, { ink: "#C43A21" });
  await expectRead(ink(page), "#c43a21");
  await expectSilence(page);
});

always(
  "whoever goes through a palette says one color for each picture, and the last one counts",
  async (page) => {
    /** A browser says each color that a hand comes across there. */
    const pull = (all: readonly string[], then?: string): Promise<void> =>
      ink(page).evaluate(
        (one: HTMLInputElement, [colors, last]) => {
          for (const color of colors) {
            one.value = color;
            one.dispatchEvent(new InputEvent("input", { bubbles: true }));
          }
          const button = [...document.querySelectorAll("button")].find(
            ({ textContent }) => textContent === last,
          );
          button?.click();
        },
        [all, then] as const,
      );
    await pull(["#111111", "#222222", "#2155c4"]);
    await expectHeard(page, ["ink #2155c4"]);
    await expectRead(ink(page), "#2155c4");
    // Whoever presses something else before that has chosen already.
    await pull(["#111111", "#c43a21"], "Save");
    await expectHeard(page, ["ink #c43a21", "save "]);
    await expectRead(ink(page), "#c43a21");
    // And it isn't lost when more happens before the next picture.
    await ink(page).evaluate((one: HTMLInputElement) => {
      const type = (field: HTMLInputElement | null, value: string): void => {
        Object.assign(field ?? {}, { value });
        field?.dispatchEvent(new InputEvent("input", { bubbles: true }));
      };
      type(one, "#00aa88");
      (window as unknown as { app: App }).app.set(() => ({ born: "1990-05-17" }));
      type(document.querySelector("[autocomplete=name]"), "Ada");
    });
    await expectHeard(page, ["name Ada", "ink #00aa88"]);
    await expectRead(ink(page), "#00aa88");
    await expectSilence(page);
  },
);

always("whoever doesn't take it over goes on showing what code says", async (page) => {
  await set(page, { does: "refuse", start: "2027-03-12", ink: "#2155c4", at: "18:30" });
  await expectRead(start(page), "March 12, 2027");
  await start(page).fill("2027-04-01");
  await expectHeard(page, ["start 2027-04-01"]);
  await expect(start(page)).toHaveValue("2027-03-12");
  await ink(page).fill("#000000");
  await expectHeard(page, ["ink #000000"]);
  await expect(ink(page)).toHaveValue("#2155c4");
  await expectRead(ink(page), "#2155c4");
  await at(page).fill("07:05");
  await expectHeard(page, ["at 07:05"]);
  await expect(at(page)).toHaveValue("18:30");
  // Also for one that has been empty.
  await set(page, { ink: "" });
  await ink(page).fill("#000000");
  await expectHeard(page, ["ink #000000"]);
  await expectRead(ink(page), "Choose a color (hint)");
  await expect(ink(page)).toHaveValue("#807f7f");
});

always("each row that comes in has a day of its own, and says it at once", async (page) => {
  await set(page, { guests: ["Ada", "Ben"], comes: "12.3.2027" });
  const days = page.getByLabel("Comes on", { exact: true });
  await expect(days).toHaveCount(2);
  // Nobody writes a day like that.
  await expectRead(days.first(), "Comes on (hint)");
  await set(page, { comes: "2027-03-12" });
  await expectRead(days.first(), "March 12, 2027");
  await expectRead(days.last(), "March 12, 2027");
  // Code hears which row it is, and leaves its day as it was.
  await days.last().fill("2027-05-02");
  await expectHeard(page, ["Ben 2027-05-02"]);
  await focus(name(page));
  await expectRead(days.last(), "March 12, 2027");
  await set(page, { guests: ["Cleo", "Ada", "Ben"] });
  await expect(days).toHaveCount(3);
  await expectRead(days.first(), "March 12, 2027");
  await set(page, { comes: "2027-04-01" });
  for (const k of [0, 1, 2]) {
    await expectRead(days.nth(k), "April 1, 2027");
  }
  await expectSilence(page);
});

/** From now on, nothing comes by itself that a page puts off for a moment (src/web/waiting.ts), until somebody calls what comes back. */
async function hold(page: Page): Promise<() => Promise<void>> {
  const held = await page.evaluateHandle(() => {
    const [wait, all] = [window.setTimeout.bind(window), [] as (() => void)[]];
    window.setTimeout = ((then: () => void, time = 0) =>
      time === 200 ? all.push(then) * 0 : wait(then, time)) as typeof window.setTimeout;
    return {
      letGo: (): void => {
        window.setTimeout = wait as typeof window.setTimeout;
        all.forEach((then) => then());
      },
    };
  });
  return () => held.evaluate(({ letGo }) => letGo());
}
always("of many days at once, each is one before anybody can use it", async (page, browserName) => {
  // Firefox takes longer for thirty of them than for the rest of the page. So they come a bit later.
  const letGo = await hold(page);
  const guests = Array.from({ length: 30 }, (_, k) => `Guest ${k}`);
  await set(page, { guests, comes: "12.3.2027" });
  const days = page.getByLabel("Comes on", { exact: true });
  const come = page.locator(".r input[type=date]");
  await expect(days).toHaveCount(30);
  await expect(come).toHaveCount(0);
  // One sees no difference.
  await expectRead(days.nth(1), "Comes on (hint)");
  await expect(days.nth(1)).toHaveCSS("opacity", "0");
  await set(page, { comes: "2027-03-12" });
  await expectRead(days.nth(1), "March 12, 2027");
  await set(page, { comes: "" });
  await expectRead(days.nth(1), "Comes on (hint)");
  // Whoever gets there with a key types into the first part of it.
  await focus(name(page));
  await page.keyboard.press("Tab");
  await expect(days.first()).toBeFocused();
  await expectRead(days.first(), "the browser's own");
  await typeDay(page, browserName, "03", "12", "2027");
  await expectHeard(page, ["Guest 0 2027-03-12"]);
  // And a press opens the calendar.
  await watchOpening(page);
  await days.nth(5).click();
  expect(await opened(page)).toEqual(["date", "done"]);
  await expect(days.nth(5)).toBeFocused();
  // Whoever can't see the page presses without a hand.
  await days.nth(7).evaluate((one: HTMLElement) => one.click());
  expect(await opened(page)).toEqual(["date", "done"]);
  await expect(come).toHaveCount(3);
  // The others come by themselves, for whoever reads all that is on the page. Nobody hears of that, and nobody loses the focus.
  await letGo();
  await expect(come).toHaveCount(30);
  await expect(days.nth(5)).toBeFocused();
  await expectRead(days.last(), "Comes on (hint)");
  await set(page, { comes: "2027-04-01" });
  await expectRead(days.last(), "April 1, 2027");
  await expectSilence(page);
});

always(
  "whoever types a day goes on when somebody changes the drawing",
  async (page, browserName) => {
    const letGo = await hold(page);
    await set(page, { guests: Array.from({ length: 30 }, (_, k) => `Guest ${k}`) });
    await focus(start(page));
    await typeDay(page, browserName, "03", "12");
    const before = await start(page).elementHandle();
    const { height } = (await start(page).boundingBox()) ?? { height: 0 };
    await set(page, { isChanged: true });
    await expect
      .poll(async () => (await start(page).boundingBox())?.height)
      .toBeGreaterThan(height);
    expect(await start(page).evaluate((now, one) => now === one, before)).toBe(true);
    await expect(start(page)).toBeFocused();
    await typeDay(page, browserName, ...(browserName === "webkit" ? ["", "2027"] : ["2027"]));
    await expectHeard(page, ["start 2027-03-12"]);
    await expect(born(page)).toHaveAttribute("type", "date");
    // These have become times, while they were still waiting to be days.
    const times = page.locator(".r input[type=time]");
    await expect(times).toHaveCount(30);
    await letGo();
    await focus(page.getByLabel("Comes on", { exact: true }).last());
    await expect(times).toHaveCount(30);
  },
);

always("a value that is no day leaves the field empty, and nobody hears of that", async (page) => {
  for (const none of ["2027-02-30", "12.3.2027", "2027-03-12T10:00:00Z", "tomorrow"]) {
    await set(page, { start: "2027-03-12" });
    await expectRead(start(page), "March 12, 2027");
    await set(page, { start: none });
    await expectRead(start(page), "Choose a day (hint)");
  }
  await set(page, { at: "25:00" });
  await expectRead(at(page), "Choose a time (hint)");
  await set(page, { at: "18:30:15" });
  await expectRead(at(page), "6:30 PM");
  await expectSilence(page);
});

always(
  "a device offers what code allows, and code hears of all else that one types",
  async (page, browserName) => {
    await set(page, { least: "2027-03-01", most: "2027-03-31" });
    await expect(start(page)).toHaveAttribute("min", "2027-03-01");
    await expect(start(page)).toHaveAttribute("max", "2027-03-31");
    await focus(start(page));
    await typeDay(page, browserName, "02", "14", "2027");
    await expectHeard(page, ["start 2027-02-14"]);
    await set(page, { wrong: true });
    await expect(start(page)).toHaveAccessibleDescription("That's too early.");
    await expect(page.getByText("That's too early.")).toBeVisible();
    // A year never gets more than four digits, also where code has an empty text for a day that nobody has said yet.
    for (const none of ["", undefined]) {
      await set(page, { least: none, most: none, wrong: false });
      await expect(start(page)).not.toHaveAttribute("min");
      await expect(start(page)).toHaveAttribute("max", "9999-12-31");
      await set(page, { least: "2027-03-01", most: "2027-03-31" });
      await expect(start(page)).toHaveAttribute("max", "2027-03-31");
    }
  },
);

/** From now on, the page keeps what it asks the device for, and nothing opens. */
const watchOpening = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const all: string[] = [];
    Object.assign(window, { opened: all });
    HTMLInputElement.prototype.showPicker = function show(this: HTMLInputElement): void {
      if (this.disabled || this.readOnly) {
        throw new DOMException("Nobody can choose here", "InvalidStateError");
      }
      all.push(this.type);
    };
    document.addEventListener("click", ({ target, defaultPrevented }) => {
      if (target instanceof HTMLInputElement) {
        all.push(defaultPrevented ? "done" : "left to the browser");
      }
    });
  });
const opened = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as { opened: string[] }).opened.splice(0));

always(
  "a press anywhere opens what the device has, and one on a label only leads there",
  async (page) => {
    await watchOpening(page);
    for (const position of [undefined, { x: 4, y: 22 }, { x: 368, y: 22 }]) {
      await start(page).click(position && { position });
      // Firefox would close it again otherwise, after a press on its own sign.
      expect(await opened(page)).toEqual(["date", "done"]);
      await expect(start(page)).toBeFocused();
    }
    await at(page).click();
    expect(await opened(page)).toEqual(["time", "done"]);
    await page.getByText(LABEL).click();
    await expect(start(page)).toBeFocused();
    expect(await opened(page)).toEqual(["left to the browser"]);
    // After that, a press on the field itself counts again.
    await start(page).click();
    expect(await opened(page)).toEqual(["date", "done"]);
    // A browser opens its palette by itself. Asked to do it as well, it would do so twice.
    await ink(page).evaluate((one) =>
      one.addEventListener("click", (event) => event.preventDefault()),
    );
    await ink(page).click();
    expect((await opened(page)).filter((one) => one === "color")).toEqual([]);
    // Nobody can choose now.
    await set(page, { does: "forget" });
    await expect(start(page)).toHaveAttribute("aria-disabled", "true");
    await expect(ink(page)).toBeDisabled();
    await start(page).click({ force: true });
    expect(await opened(page)).toEqual(["left to the browser"]);
    await expectSilence(page);
  },
);

always("all of a field is there for a press, up to its corners", async (page) => {
  // A browser gives some of them a size of its own, and that's lower than the field.
  for (const field of [start(page), at(page), ink(page)]) {
    const missed = await field.evaluate((one) => {
      const { left, top, right, bottom } = (one.parentElement as Element).getBoundingClientRect();
      return [left + 3, right - 3].flatMap((x) =>
        [top + 3, bottom - 3].filter((y) => document.elementFromPoint(x, y) !== one),
      );
    });
    expect(missed).toEqual([]);
  }
});

always(
  "in a menu, the arrow keys are for the day, and Escape still closes the menu",
  async (page, browserName) => {
    const more = page.getByRole("button", { name: "More" });
    await focus(more);
    await page.keyboard.press("Enter");
    const until = page.getByLabel("Until", { exact: true });
    await expect(until).toBeFocused();
    await expectRead(until, "the browser's own");
    await typeDay(page, browserName, "03", "12", "2027");
    await expectHeard(page, ["until 2027-03-12"]);
    await page.keyboard.press("ArrowUp");
    await expectHeard(page, ["until 2028-03-12"]);
    await page.keyboard.press("ArrowDown");
    await expectHeard(page, ["until 2027-03-12"]);
    await expect(until).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(until).toBeHidden();
    await expect(more).toBeFocused();
  },
);

always("one hears what it's for, and what is wrong with it", async (page) => {
  await bringAxe(page);
  expect(await wrongOn(page)).toEqual([]);
  // One reads the hint in there, so one hears it as well.
  await expect(start(page)).toHaveAccessibleDescription("Choose a day");
  // Without a label, it's the name.
  await expect(at(page)).toHaveAccessibleDescription("");
  await expect(ink(page)).toHaveAccessibleDescription("");
  await set(page, { start: "2027-03-12", ink: "#2155c4" });
  await expect(start(page)).toHaveAccessibleName(LABEL);
  await expect(start(page)).toHaveAccessibleDescription("");
  await set(page, { wrong: true });
  await expect(start(page)).toHaveAccessibleDescription("That's too early.");
  await expect(start(page)).toHaveAttribute("aria-invalid", "true");
  expect(await wrongOn(page)).toEqual([]);
});

always("a color has the focus back as soon as somebody can choose again", async (page) => {
  const save = page.getByRole("button", { name: "Save" });
  await focus(ink(page));
  await set(page, { does: "forget" });
  await expect(ink(page)).toBeDisabled();
  // Until then, it's on the box around it, so Tab goes on from there.
  await expect(ink(page).locator("..")).toBeFocused();
  await set(page, { does: "take" });
  await expect(ink(page)).toBeFocused();
  // Whoever has gone elsewhere meanwhile stays there.
  await set(page, { does: "forget" });
  await focus(save);
  await set(page, { does: "take" });
  await expect(ink(page)).toBeEnabled();
  await expect(save).toBeFocused();
  await expectSilence(page);
});

always(
  "whoever is in a day while nobody can type goes on there after that",
  async (page, browserName) => {
    for (const field of [start(page), at(page)]) {
      await focus(field);
      await set(page, { does: "forget" });
      await expect(field).toHaveAttribute("aria-disabled", "true");
      await quiet(page);
      // Firefox lets no day have it that is off. So there, it waits on the box around it, as for a color.
      await expect(browserName === "firefox" ? field.locator("..") : field).toBeFocused();
      await set(page, { does: "take" });
      await expect(field).toBeFocused();
    }
    await expectSilence(page);
  },
);

always("one gets through all of them with the keyboard", async (page) => {
  const all = [start(page), born(page), at(page), ink(page), name(page)];
  for (const field of all) {
    await focus(field);
    // Safari draws none by itself around a day.
    await expect(field).toHaveCSS("outline-style", "solid");
    await expect(field).toHaveCSS("outline-width", "2px");
  }
  await focus(start(page));
  const order: number[] = [];
  for (let k = 0; k < 20 && order.at(-1) !== all.length - 1; k++) {
    const now = await Promise.all(
      all.map((one) => one.evaluate((field) => field === document.activeElement)),
    );
    order.push(now.indexOf(true));
    await page.keyboard.press("Tab");
  }
  // Each part of a day is a stop of its own. Safari only stops at a color for whoever has asked for that.
  expect([...new Set(order)].filter((one) => one !== 3)).toEqual([0, 1, 2, 4]);
  expect(order).toEqual([...order].sort());
});

test("nothing is there that one could mark or put a cursor in", async ({ page }) => {
  await open(page, false, { start: { start: "2027-03-12" } });
  // Code writes into them while they have the focus. A browser throws when somebody asks for the cursor there.
  for (const [field, value] of [
    [start(page), { start: "2027-04-01" }],
    [at(page), { at: "07:05" }],
    [ink(page), { ink: "#c43a21" }],
  ] as const) {
    await focus(field);
    await set(page, value);
    await expect(field).toHaveValue(Object.values(value)[0] ?? "");
    await expect(field).toBeFocused();
  }
  await focus(name(page));
  await expectRead(start(page), "April 1, 2027");
  await expectRead(at(page), "7:05 AM");
});
